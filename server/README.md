# Backend WebApp Seiren

Este diretório contém a API Express, persistência SQLite local, migrations e testes automatizados. A documentação principal e atualizada do projeto está no [README da raiz](../README.md), incluindo instalação, variáveis de ambiente, logging Pino, rotas, testes e limitações de hospedagem.

## Início rápido

Requer Node.js 22 ou superior:

```powershell
npm install
node src/db/criar-usuario.js gerente "umaSenhaForte123" "Gerente" --admin
npm start
```

O servidor aplica as migrations na inicialização e serve a aplicação em `http://localhost:3000` por padrão. Execute `npm test` neste diretório para rodar os testes.
