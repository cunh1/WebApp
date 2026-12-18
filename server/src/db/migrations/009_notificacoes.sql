-- Notificações individuais, vinculadas ao usuário e ao chamado quando ele ainda existe.
CREATE TABLE notificacoes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
  chamado_id INTEGER REFERENCES chamados(id) ON DELETE SET NULL,
  evento TEXT NOT NULL CHECK (evento IN ('novo_chamado', 'atualizado', 'em_atendimento', 'fechado', 'cancelado')),
  chave_evento TEXT NOT NULL,
  titulo TEXT NOT NULL,
  mensagem TEXT NOT NULL,
  criada_em TEXT NOT NULL DEFAULT (datetime('now')),
  lida_em TEXT,
  UNIQUE (usuario_id, chave_evento)
);
CREATE INDEX idx_notificacoes_usuario_leitura_data
  ON notificacoes(usuario_id, lida_em, criada_em DESC, id DESC);
