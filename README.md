# WebApp Seiren

Sistema web de chamados com autenticação, usuários e perfis de atendimento. O backend em Node.js e Express também serve os arquivos do frontend em `public/`. O banco local usa SQLite com `better-sqlite3`.

## Estado atual

- Login com sessão em cookie `httpOnly`, limitação de tentativas e senha derivada com `scrypt`.
- Perfis `usuario`, `admin`, `ti` e `manutencao`; a autorização é verificada no backend.
- Abertura, consulta, edição de chamados abertos, início de atendimento, fechamento, cancelamento com motivo e exclusão definitiva pelo autor.
- Painel administrativo para consultar, criar, editar, ativar/desativar e excluir usuários. A exclusão de usuários com chamados associados é bloqueada para preservar o histórico.
- Logs estruturados com Pino, incluindo request ID, método, rota, status e duração. O sistema não registra dados de formulários, credenciais, cookies, tokens ou conteúdo/anexos de chamados.

## Requisitos e início local

Requer Node.js 22 ou superior. No PowerShell:

```powershell
cd server
npm install
node src/db/criar-usuario.js gerente "umaSenhaForte123" "Gerente" --admin
npm start
```

O servidor aplica as migrations ao iniciar. Depois, abra <http://localhost:3000> e entre com a conta criada. Para desenvolvimento com reinício automático, use `npm run dev`.

O exemplo de configuração está em `server/.env.example`. O servidor lê variáveis do ambiente do processo; o arquivo `.env.example` serve como referência e não é carregado automaticamente. As principais variáveis são:

| Variável | Padrão | Descrição |
| --- | --- | --- |
| `NODE_ENV` | `development` | Use `production` em produção. |
| `PORT` | `3000` | Porta HTTP local. |
| `DB_PATH` | `server/webapp-seiren/app.sqlite` | Caminho do banco SQLite. |
| `UPLOADS_PATH` | `server/webapp-seiren/uploads` | Diretório local de anexos. |
| `LOG_LEVEL` | `debug` em desenvolvimento; `info` em produção | `fatal`, `error`, `warn`, `info`, `debug`, `trace` ou `silent`. |
| `LOG_PRETTY` | `true` em desenvolvimento | Defina `false` para saída JSON também localmente. No Vercel, os logs permanecem JSON. |
| `SCRYPT_N` | `131072` | Custo do `scrypt`; mantenha o padrão em produção. |

Em produção, configure as variáveis diretamente no ambiente de hospedagem. Não coloque senhas ou segredos no repositório.

## Logging

O logger central está em `server/src/logger.js`; o middleware HTTP está em `server/src/middlewares/log.js`.

- Cada requisição recebe um UUID próprio, retornado no cabeçalho `X-Request-Id`.
- O evento `http.request.completed` registra request ID, método, rota normalizada, status HTTP e duração.
- Falhas no login aparecem como `auth.failure`. Ações administrativas relevantes têm eventos próprios, correlacionados pelo mesmo request ID.
- Erros inesperados e falhas fatais são registrados para diagnóstico; a resposta ao cliente continua sem stack trace ou caminho interno.
- Em desenvolvimento, `pino-pretty` produz saída legível. Em produção e no Vercel, Pino produz JSON.
- Não são registrados corpos de requisição/resposta, senhas ou hashes, cookies, tokens, cabeçalhos de autorização, dados pessoais desnecessários, descrições/solicitações de chamados nem anexos.

Exemplo de log JSON:

```json
{"level":30,"time":"2026-12-02T15:29:37.687Z","service":"webapp-seiren","environment":"production","event":"http.request.completed","requestId":"dd495e95-3e24-43ee-b36b-fccb4efae2f9","method":"GET","route":"/saude","statusCode":200,"durationMs":2,"msg":"Requisição concluída"}
```

## Rotas principais

Todas as rotas de autenticação e chamados usam sessão. As rotas `/admin/*` também exigem perfil `admin`.

| Método e rota | Uso |
| --- | --- |
| `POST /auth/login` | Inicia sessão. |
| `POST /auth/logout` | Encerra sessão. |
| `GET /auth/eu` | Retorna a identidade da sessão atual. |
| `GET /chamados` | Lista chamados; aceita filtros como `tipo` e `incluirCancelados=1`. |
| `GET /chamados/:id` | Consulta um chamado. |
| `POST /chamados` | Abre chamado com descrição, setor e campos opcionais. |
| `PUT /chamados/:id` | Edita chamado aberto conforme as permissões; também fecha chamado com `status: "fechado"` e solução. |
| `POST /chamados/:id/atendimento` | Inicia atendimento para o setor autorizado ou administrador. |
| `DELETE /chamados/:id` | Cancela chamado com motivo, conforme as permissões do setor. |
| `DELETE /chamados/:id/excluir` | Exclui definitivamente chamado aberto pelo próprio autor. Chamados encerrados/cancelados são preservados. |
| `GET/POST /admin/usuarios` | Lista ou cria usuários; somente administrador. |
| `PUT/PATCH/DELETE /admin/usuarios/:id` | Atualiza, ativa/desativa ou exclui usuário; somente administrador. |
| `GET /saude` | Verifica a conexão com o banco. |

## Testes

Execute a partir de `server/`:

```powershell
npm test
```

Última validação registrada em 2 de dezembro de 2026: 45 testes, 44 aprovados e 1 falhou. O teste `roles.test.js` — “edição do autor funciona em chamado legado sem setor_responsavel...” — espera `403` ao editar um chamado legado do próprio autor, mas a rota responde `200`. Essa divergência de comportamento já está identificada e não foi alterada durante a implementação dos logs. Os cinco testes de logging passaram, incluindo request IDs em requisições HTTP reais, respostas de sucesso/erro, saída JSON, ausência de dados sensíveis e ausência de log de acesso duplicado.

## Estrutura

```text
public/                 Frontend servido pelo Express
server/src/app.js       Configuração do Express, rotas e erros HTTP
server/src/server.js    Inicialização, migrations e encerramento local
server/src/logger.js    Logger Pino centralizado
server/src/middlewares/ Middlewares de segurança, sessão e logging
server/src/routes/      Rotas de autenticação, chamados, uploads e administração
server/src/repositories/Consultas e persistência SQLite
server/src/db/migrations/ Migrations SQL
server/test/            Testes automatizados
```

## Seguranca e acesso da conta

- "Manter conectado" cria cookie persistente `httpOnly` no prazo maximo definido pelo servidor; sem a opcao, o cookie dura ate o navegador fechar e a sessao expira apos 7 dias sem atividade. Nenhum token de autenticacao fica no `localStorage`.
- A tela "Seguranca da conta" mostra o acesso anterior, dispositivos/sessoes ativas, permite encerrar outras sessoes ou todas, e altera a senha mediante a senha atual.
- Contas novas provisionadas pelo administrador, redefinidas pelo administrador ou criadas pelo bootstrap inicial devem escolher uma senha propria antes de usar os chamados. Contas existentes mantem o acesso atual.
- `AUTH_JANELA_TENTATIVAS_MIN`, `AUTH_MAX_FALHAS_LOGIN` e `AUTH_MAX_FALHAS_IP` configuram a janela e limites de tentativas; os padroes sao 15 minutos, 5 por login e 20 por IP.
- A migracao `008_auth_experience.sql` adiciona o ultimo login, o sinalizador de senha inicial pendente e o acesso anterior associado a cada sessao. Ela e aplicada automaticamente na inicializacao.

Rotas: `POST /auth/senha`, `GET /auth/sessoes`, `DELETE /auth/sessoes/outras`, `DELETE /auth/sessoes/:id` e `DELETE /auth/sessoes` (com `incluirAtual: true` para encerrar tambem a sessao atual).

## Hospedagem

A configuração atual do Vercel serve a aplicação, mas o armazenamento local do SQLite e dos anexos não é persistente nem compartilhado entre funções. Não use essa configuração como produção com dados reais. Um deploy persistente exige migrar o banco e os anexos para serviços de armazenamento adequados e validar a aplicação com esses serviços.
