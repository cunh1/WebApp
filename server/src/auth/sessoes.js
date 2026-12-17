import crypto from 'node:crypto';
import { db } from '../db/connection.js';
import { config } from '../config.js';
import { paraSql, deSql } from './tempo.js';

const novoToken = () => crypto.randomBytes(32).toString('base64url');
const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

export function criarSessao(usuarioId, { ip, userAgent, manterConectado = false } = {}) {
  const token = novoToken();
  const agora = Date.now();
  const iniciar = db.transaction(() => {
    const anterior = db.prepare('SELECT ultimo_login_em FROM usuarios WHERE id = ?').get(usuarioId)?.ultimo_login_em ?? null;
    db.prepare('UPDATE usuarios SET ultimo_login_em = ? WHERE id = ?').run(paraSql(agora), usuarioId);
    db.prepare(
      `INSERT INTO sessoes (usuario_id, token_hash, criada_em, ultimo_uso_em, expira_em, ip, user_agent, manter_conectado, acesso_anterior_em)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(usuarioId, hashToken(token), paraSql(agora), paraSql(agora), paraSql(agora + config.auth.sessaoMaxMs), ip ?? null, userAgent ?? null, manterConectado ? 1 : 0, anterior);

    db.prepare(
      `DELETE FROM sessoes WHERE usuario_id = ?
         AND id NOT IN (SELECT id FROM sessoes WHERE usuario_id = ? ORDER BY id DESC LIMIT ?)`,
    ).run(usuarioId, usuarioId, config.auth.maxSessoesPorUsuario);
    return { anterior };
  });
  const { anterior } = iniciar.immediate();
  return { token, anterior };
}

export function validarSessao(token) {
  if (typeof token !== 'string' || token.length > 200) return null;
  const linha = db
    .prepare(
      `SELECT s.id AS sessao_id, s.ultimo_uso_em, s.expira_em, s.manter_conectado, s.acesso_anterior_em,
              u.id, u.nome, u.login, u.papel, u.cargo, u.setor, u.ativo, u.trocar_senha_proximo_login
         FROM sessoes s JOIN usuarios u ON u.id = s.usuario_id
        WHERE s.token_hash = ?`,
    )
    .get(hashToken(token));
  if (!linha || !linha.ativo) {
    if (linha) db.prepare('DELETE FROM sessoes WHERE id = ?').run(linha.sessao_id);
    return null;
  }

  const agora = Date.now();
  const limiteInatividade = linha.manter_conectado ? config.auth.sessaoMaxMs : config.auth.sessaoInatividadeMs;
  const inativa = agora - deSql(linha.ultimo_uso_em) > limiteInatividade;
  if (inativa || deSql(linha.expira_em) <= agora) {
    db.prepare('DELETE FROM sessoes WHERE id = ?').run(linha.sessao_id);
    return null;
  }

  if (agora - deSql(linha.ultimo_uso_em) > 60 * 1000) {
    db.prepare('UPDATE sessoes SET ultimo_uso_em = ? WHERE id = ?').run(paraSql(agora), linha.sessao_id);
  }
  return { sessaoId: linha.sessao_id, usuario: { id: linha.id, nome: linha.nome, login: linha.login,
    papel: linha.cargo || linha.papel, cargo: linha.cargo || linha.papel, setor: linha.setor ?? null,
    precisaConfigurarSenha: Boolean(linha.trocar_senha_proximo_login), ultimoAcessoAnterior: linha.acesso_anterior_em } };
}

export function revogarSessao(token) {
  if (typeof token === 'string') db.prepare('DELETE FROM sessoes WHERE token_hash = ?').run(hashToken(token));
}

function navegador(userAgent = '') {
  if (/Edg\//i.test(userAgent)) return 'Microsoft Edge';
  if (/Firefox\//i.test(userAgent)) return 'Firefox';
  if (/Chrome\//i.test(userAgent) && !/Chromium/i.test(userAgent)) return 'Google Chrome';
  if (/Safari\//i.test(userAgent) && !/Chrome\//i.test(userAgent)) return 'Safari';
  return userAgent ? 'Navegador desconhecido' : 'Navegador não identificado';
}
function dispositivo(userAgent = '') {
  if (/iPhone/i.test(userAgent)) return 'iPhone';
  if (/iPad/i.test(userAgent)) return 'iPad';
  if (/Android/i.test(userAgent)) return /Mobile/i.test(userAgent) ? 'Celular Android' : 'Tablet Android';
  if (/Windows/i.test(userAgent)) return 'Windows';
  if (/Mac OS/i.test(userAgent)) return 'macOS';
  if (/Linux/i.test(userAgent)) return 'Linux';
  return 'Dispositivo não identificado';
}
export function listarSessoes(usuarioId, sessaoAtualId) {
  const linhas = db.prepare(`SELECT id, criada_em, ultimo_uso_em, expira_em, manter_conectado, user_agent, acesso_anterior_em
    FROM sessoes WHERE usuario_id = ? ORDER BY ultimo_uso_em DESC`).all(usuarioId);
  return linhas.map((s) => ({ id: s.id, atual: s.id === sessaoAtualId,
    dispositivo: dispositivo(s.user_agent), navegador: navegador(s.user_agent),
    criadaEm: s.criada_em, ultimaAtividade: s.ultimo_uso_em,
    manterConectado: Boolean(s.manter_conectado), acessoAnterior: s.acesso_anterior_em }));
}
export function encerrarOutrasSessoes(usuarioId, sessaoAtualId) {
  return db.prepare('DELETE FROM sessoes WHERE usuario_id = ? AND id <> ?').run(usuarioId, sessaoAtualId).changes;
}
export function encerrarSessaoDoUsuario(usuarioId, sessaoId) {
  return db.prepare('DELETE FROM sessoes WHERE usuario_id = ? AND id = ?').run(usuarioId, sessaoId).changes > 0;
}
export function encerrarTodasSessoes(usuarioId) {
  return db.prepare('DELETE FROM sessoes WHERE usuario_id = ?').run(usuarioId).changes;
}
