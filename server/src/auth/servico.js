import { config } from '../config.js';
import { ErroHttp } from '../erros.js';
import * as usuarios from '../repositories/usuarios.js';
import * as limitador from './limitador.js';
import { hashSenha, validarSenha, verificarSenha, obterHashFalso } from './senha.js';
import { criarSessao, revogarSessao, encerrarOutrasSessoes } from './sessoes.js';

const muitasTentativas = (ms) => new ErroHttp(429, 'Muitas tentativas. Aguarde antes de tentar novamente.', { retryAfterMs: ms });

export async function login({ login, senha, manterConectado = false }, { ip, userAgent } = {}) {
  if (typeof login !== 'string' || !login.trim() || typeof senha !== 'string' || !senha) {
    throw new ErroHttp(400, 'Informe login e senha');
  }
  if (login.trim().length > 60 || senha.length > 128) throw new ErroHttp(400, 'Login ou senha fora do limite permitido.');
  login = login.trim();

  const { janelaTentativasMs: janela, maxFalhasPorLogin, maxFalhasPorIp } = config.auth;
  limitador.limparAntigas(janela);
  const chaveLogin = `login:${login.normalize('NFKC').toLocaleLowerCase('pt-BR')}`;
  const chaveIp = `ip:${ip ?? 'desconhecido'}`;

  const tentativasLogin = limitador.contar(chaveLogin, janela);
  const tentativasIp = limitador.contar(chaveIp, janela);
  if (tentativasLogin >= maxFalhasPorLogin || tentativasIp >= maxFalhasPorIp) {
    throw muitasTentativas(Math.max(limitador.tempoRestante(chaveLogin, janela), limitador.tempoRestante(chaveIp, janela)));
  }

  const usuario = usuarios.buscarPorLogin(login);
  const ok = await verificarSenha(senha, usuario?.senha_hash ?? (await obterHashFalso()));

  if (!usuario || !ok || usuario.ativo === 0) {
    limitador.registrar(chaveLogin);
    limitador.registrar(chaveIp);
    throw new ErroHttp(401, 'Login ou senha incorretos'); // mesma mensagem do script.js original
  }

  const lembrar = manterConectado === true;
  const { token, anterior } = criarSessao(usuario.id, { ip, userAgent, manterConectado: lembrar });
  limitador.limpar(chaveLogin);
  return { token, usuario: { ...usuarios.paraPublico(usuario), precisaConfigurarSenha: Boolean(usuario.trocar_senha_proximo_login), ultimoAcessoAnterior: anterior }, manterConectado: lembrar };
}

export function logout(token) {
  revogarSessao(token);
}

export async function alterarSenha({ usuarioId, sessaoId, senhaAtual, novaSenha }) {
  if (typeof senhaAtual !== 'string' || typeof novaSenha !== 'string') throw new ErroHttp(400, 'Informe a senha atual e a nova senha.');
  const erros = validarSenha(novaSenha);
  if (erros.length) throw new ErroHttp(400, erros.join('; '));
  if (senhaAtual === novaSenha) throw new ErroHttp(400, 'Escolha uma senha diferente da atual.');
  const usuario = usuarios.buscarPorId(usuarioId);
  if (!usuario || !(await verificarSenha(senhaAtual, usuario.senha_hash))) throw new ErroHttp(400, 'A senha atual não confere.');
  const hash = await hashSenha(novaSenha);
  usuarios.atualizarSenha(usuarioId, hash);
  encerrarOutrasSessoes(usuarioId, sessaoId);
}
