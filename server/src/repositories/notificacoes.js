import { db } from '../db/connection.js';

const SQL_INSERIR = `INSERT INTO notificacoes
  (usuario_id, chamado_id, evento, chave_evento, titulo, mensagem)
  VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(usuario_id, chave_evento) DO NOTHING`;

export function criarParaUsuarios(usuarioIds, { chamadoId, evento, chaveEvento, titulo, mensagem }) {
  const ids = [...new Set(usuarioIds)].filter((id) => Number.isInteger(id) && id > 0);
  const gravar = db.transaction(() => {
    const inserir = db.prepare(SQL_INSERIR);
    for (const id of ids) inserir.run(id, chamadoId, evento, chaveEvento, titulo, mensagem);
  });
  gravar();
}

export function avisarSetor({ setor, autorId, chamadoId, numero }) {
  const cargos = setor === 'TI' ? ['ti'] : ['manutencao'];
  const placeholders = cargos.map(() => '?').join(',');
  const usuarios = db.prepare(`SELECT id FROM usuarios WHERE ativo=1 AND (cargo='admin' OR cargo IN (${placeholders}))`).all(...cargos);
  criarParaUsuarios(usuarios.map((u) => u.id).filter((id) => id !== autorId), {
    chamadoId, evento: 'novo_chamado', chaveEvento: `novo:${chamadoId}`,
    titulo: `Novo chamado #${numero}`, mensagem: `Um chamado foi aberto para o setor ${setor}.`,
  });
}

export function avisarAutor({ autorId, atorId, chamadoId, numero, evento, titulo, mensagem, chaveEvento }) {
  if (!autorId || autorId === atorId) return;
  criarParaUsuarios([autorId], { chamadoId, evento, chaveEvento, titulo: `${titulo} · #${numero}`, mensagem });
}

export function listar(usuarioId, limite = 30) {
  return db.prepare(`SELECT id, chamado_id AS chamadoId, evento, titulo, mensagem,
      criada_em AS criadaEm, lida_em AS lidaEm
    FROM notificacoes WHERE usuario_id=? ORDER BY criada_em DESC, id DESC LIMIT ?`).all(usuarioId, limite);
}
export function pertenceAoUsuario(usuarioId, id) {
  return Boolean(db.prepare('SELECT 1 FROM notificacoes WHERE id=? AND usuario_id=?').get(id, usuarioId));
}
export function contarNaoLidas(usuarioId) {
  return db.prepare('SELECT COUNT(*) AS total FROM notificacoes WHERE usuario_id=? AND lida_em IS NULL').get(usuarioId).total;
}
export function marcarLida(usuarioId, id) {
  return db.prepare("UPDATE notificacoes SET lida_em=datetime('now') WHERE id=? AND usuario_id=? AND lida_em IS NULL").run(id, usuarioId).changes;
}
export function marcarTodasLidas(usuarioId) {
  return db.prepare("UPDATE notificacoes SET lida_em=datetime('now') WHERE usuario_id=? AND lida_em IS NULL").run(usuarioId).changes;
}
