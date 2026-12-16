import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const TEMP = path.resolve(os.tmpdir());

function dentroDe(pai, filho) {
  const relativo = path.relative(pai, filho);
  return relativo === '' || (!relativo.startsWith(`..${path.sep}`) && relativo !== '..' && !path.isAbsolute(relativo));
}

/** Cria um banco e diretório de uploads exclusivos, configura o ambiente antes de importar SQLite e aplica as migrations. */
export async function criarAmbienteTeste(prefixo = 'webapp-test-') {
  if (process.env.NODE_ENV === 'production' || process.env.VERCEL === '1') {
    throw new Error('A suíte de testes não pode iniciar com NODE_ENV=production ou VERCEL=1.');
  }

  const pasta = fs.mkdtempSync(path.join(TEMP, prefixo));
  const banco = path.join(pasta, 'teste.sqlite');
  const uploads = path.join(pasta, 'uploads');
  assert.ok(dentroDe(TEMP, pasta), 'Diretório de teste precisa estar dentro do diretório temporário do sistema.');

  process.env.DB_PATH = banco;
  process.env.UPLOADS_PATH = uploads;
  process.env.SCRYPT_N = '1024';

  let db;
  try {
    // Importações dinâmicas são intencionais: config.js e connection.js leem o ambiente ao importar.
    const [{ db: bancoTeste }, { migrar }, { config }] = await Promise.all([
      import('../src/db/connection.js'),
      import('../src/db/migrate.js'),
      import('../src/config.js'),
    ]);
    db = bancoTeste;
    assert.equal(path.resolve(config.caminhoBanco), banco, 'SQLite não está apontando para o banco isolado.');
    assert.ok(dentroDe(pasta, path.resolve(config.caminhoBanco)), 'DB_PATH saiu da pasta temporária da suíte.');
    migrar(db, config.pastaMigracoes);

    let fechado = false;
    return {
      db,
      config,
      pasta,
      async fechar(servidor) {
        if (servidor?.listening) {
          await new Promise((resolve, reject) => servidor.close((erro) => erro ? reject(erro) : resolve()));
        }
        if (!fechado) {
          db.close();
          fechado = true;
        }
        const alvo = path.resolve(pasta);
        assert.ok(dentroDe(TEMP, alvo) && alvo !== TEMP, 'Recusa cleanup fora de uma pasta de teste dedicada.');
        if (fs.existsSync(alvo)) fs.rmSync(alvo, { recursive: true, force: true });
      },
    };
  } catch (erro) {
    try { if (db?.open) db.close(); } catch {}
    const alvo = path.resolve(pasta);
    if (dentroDe(TEMP, alvo) && alvo !== TEMP && fs.existsSync(alvo)) fs.rmSync(alvo, { recursive: true, force: true });
    throw erro;
  }
}
