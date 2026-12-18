import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { criarAmbienteTeste } from '../test-support/ambiente.js';
import { criarUsuarioFicticio } from '../test-support/fixtures.js';

const ambiente = await criarAmbienteTeste('webapp-notifications-test-');
const { db } = ambiente;
const { app } = await import('../src/app.js');
let server, base;
before(async () => {
  await new Promise((resolve) => {
    server = app.listen(0, () => { base = `http://127.0.0.1:${server.address().port}`; resolve(); });
  });
});
after(async () => ambiente.fechar(server));
function cliente() {
  let cookie = '';
  async function call(url, method = 'GET', body) {
    const response = await fetch(base + url, {
      method,
      headers: { ...(cookie ? { Cookie: cookie } : {}), ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const setCookie = response.headers.get('set-cookie');
    if (setCookie) cookie = setCookie.split(';')[0];
    return { status: response.status, data: (response.headers.get('content-type') || '').includes('json') ? await response.json() : null };
  }
  return { call, get: (url) => call(url), post: (url, body) => call(url, 'POST', body), put: (url, body) => call(url, 'PUT', body), patch: (url) => call(url, 'PATCH') };
}
let seq = 0;
async function criarUsuario(cargo) {
  const login = `notification_${cargo}_${++seq}`;
  await criarUsuarioFicticio(db, { nome: login, login, senha: 'senha12345', cargo });
  const api = cliente();
  assert.equal((await api.post('/auth/login', { login, senha: 'senha12345' })).status, 200);
  return api;
}

test('notificações são direcionadas ao setor e ao autor, com leitura individual protegida', async () => {
  const autor = await criarUsuario('usuario');
  const outroUsuario = await criarUsuario('usuario');
  const ti = await criarUsuario('ti');
  const manutencao = await criarUsuario('manutencao');
  const admin = await criarUsuario('admin');

  const criado = await autor.post('/chamados', { descricao: 'Computador sem rede', tipo: 'T.I', setorResponsavel: 'TI' });
  assert.equal(criado.status, 201);
  const chamadoId = criado.data.id;
  const avisoTi = await ti.get('/notificacoes');
  assert.equal(avisoTi.data.naoLidas, 1);
  assert.equal(avisoTi.data.itens[0].evento, 'novo_chamado');
  assert.equal(avisoTi.data.itens[0].chamadoId, chamadoId);
  assert.equal((await admin.get('/notificacoes')).data.itens.length, 1);
  assert.equal((await manutencao.get('/notificacoes')).data.itens.length, 0);
  assert.equal((await autor.get('/notificacoes')).data.itens.length, 0);
  assert.equal((await outroUsuario.get('/notificacoes')).data.itens.length, 0);

  const atendimento = await ti.post(`/chamados/${chamadoId}/atendimento`);
  assert.equal(atendimento.status, 200);
  const avisoAutor = await autor.get('/notificacoes');
  assert.equal(avisoAutor.data.naoLidas, 1);
  const idNotificacao = avisoAutor.data.itens[0].id;
  assert.equal(avisoAutor.data.itens[0].evento, 'em_atendimento');
  assert.equal((await outroUsuario.patch(`/notificacoes/${idNotificacao}/lida`)).status, 404);
  assert.equal((await autor.patch(`/notificacoes/${idNotificacao}/lida`)).status, 200);
  assert.equal((await autor.get('/notificacoes')).data.naoLidas, 0);

  const fechado = await ti.put(`/chamados/${chamadoId}`, { status: 'fechado', solucao: 'Adaptador de rede substituído' });
  assert.equal(fechado.status, 200);
  assert.equal((await autor.get('/notificacoes')).data.itens[0].evento, 'fechado');
  assert.equal((await autor.patch('/notificacoes/lidas')).data.naoLidas, 0);
  assert.equal((await autor.get('/notificacoes')).data.naoLidas, 0);
});
