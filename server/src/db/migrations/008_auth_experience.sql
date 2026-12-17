ALTER TABLE usuarios ADD COLUMN ultimo_login_em TEXT;
ALTER TABLE usuarios ADD COLUMN trocar_senha_proximo_login INTEGER NOT NULL DEFAULT 0
  CHECK (trocar_senha_proximo_login IN (0, 1));

ALTER TABLE sessoes ADD COLUMN acesso_anterior_em TEXT;
CREATE INDEX idx_tentativas_login_data ON tentativas_login (criada_em);
