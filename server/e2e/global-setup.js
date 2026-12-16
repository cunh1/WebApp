import { criarAmbienteTeste } from '../test-support/ambiente.js';
import { criarUsuarioFicticio } from '../test-support/fixtures.js';
import { iniciarServidorTeste } from './server.js';

export default async function globalSetup() {
  if (process.env.NODE_ENV === 'production' || process.env.VERCEL === '1') {
    throw new Error('E2E recusado: não pode iniciar em produção/Vercel.');
  }
  process.env.NODE_ENV = 'test';
  delete process.env.VERCEL;

  const ambiente = await criarAmbienteTeste('webapp-e2e-');
  try {
    await criarUsuarioFicticio(ambiente.db, { login: 'e2e_solicitante', nome: 'Solicitante E2E' });
    await criarUsuarioFicticio(ambiente.db, { login: 'e2e_ti', nome: 'Operador TI E2E', cargo: 'ti' });

    const servidor = await iniciarServidorTeste(4175);
    process.env.PLAYWRIGHT_BASE_URL = 'http://127.0.0.1:4175';
    return async () => ambiente.fechar(servidor);
  } catch (erro) {
    await ambiente.fechar();
    throw erro;
  }
}
