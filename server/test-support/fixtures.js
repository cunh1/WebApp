/** Cria uma conta fictícia diretamente no banco temporário da suíte. */
export async function criarUsuarioFicticio(db, {
  nome = 'Usuário de teste',
  login,
  senha = 'senha12345',
  cargo = 'usuario',
  setor = cargo === 'ti' ? 'TI' : cargo === 'manutencao' ? 'Manutenção' : null,
  ativo = true,
} = {}) {
  if (!login || typeof login !== 'string') throw new TypeError('Fixture de usuário exige login fictício.');
  const { hashSenha } = await import('../src/auth/senha.js');
  const senhaHash = await hashSenha(senha);
  const info = db.prepare(`INSERT INTO usuarios (nome, login, senha_hash, papel, cargo, setor, ativo)
    VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .run(nome, login, senhaHash, cargo === 'admin' ? 'admin' : 'usuario', cargo, setor, ativo ? 1 : 0);
  return { id: Number(info.lastInsertRowid), nome, login, senha, cargo, setor, ativo };
}

/** Cria um chamado fictício vinculado a um usuário da mesma base temporária. */
export function criarChamadoFicticio(db, {
  usuarioId,
  descricao = 'Chamado fictício de teste',
  tipo = 'T.I',
  setorResponsavel = tipo === 'T.I' ? 'TI' : 'Manutenção',
  status = 'aberto',
  evento = null,
  solicitacao = null,
} = {}) {
  if (!Number.isInteger(usuarioId)) throw new TypeError('Fixture de chamado exige usuarioId válido.');
  const info = db.prepare(`INSERT INTO chamados (usuario_id, descricao, tipo, setor_responsavel, status, evento, solicitacao)
    VALUES (?, ?, ?, ?, ?, ?, ?)`)
    .run(usuarioId, descricao, tipo, setorResponsavel, status, evento, solicitacao);
  return { id: Number(info.lastInsertRowid), usuarioId, descricao, tipo, setorResponsavel, status, evento, solicitacao };
}
