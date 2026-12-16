import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { criarAmbienteTeste } from '../test-support/ambiente.js';
import { criarUsuarioFicticio } from '../test-support/fixtures.js';

const ambiente = await criarAmbienteTeste('webapp-supertest-');
const { db } = ambiente;
const { app } = await import('../src/app.js');
const usuario = await criarUsuarioFicticio(db, { login: 'supertest_ficticio', senha: 'senha12345' });

after(() => ambiente.fechar());

test('Supertest mantém a sessão autenticada entre requisições ao app Express', async () => {
  await request(app).get('/chamados').expect(401);

  const navegador = request.agent(app);
  const login = await navegador.post('/auth/login').send({ login: usuario.login, senha: usuario.senha }).expect(200);
  assert.equal(login.body.usuario.login, usuario.login);
  await navegador.get('/auth/eu').expect(200).expect(({ body }) => {
    assert.equal(body.usuario.login, usuario.login);
  });
});
