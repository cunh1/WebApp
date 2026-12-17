import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { criarAmbienteTeste } from '../test-support/ambiente.js';
import { criarUsuarioFicticio } from '../test-support/fixtures.js';

const ambiente = await criarAmbienteTeste('webapp-auth-experience-');
const { db, config } = ambiente;
const { app } = await import('../src/app.js');
const auth = await import('../src/auth/servico.js');
after(() => ambiente.fechar());

async function criar(login, extras = {}) {
  return criarUsuarioFicticio(db, { login, senha: 'senhaInicial123', ...extras });
}
async function entrar(login, senha = 'senhaInicial123', manterConectado = false) {
  const cli = request.agent(app);
  const resposta = await cli.post('/auth/login').send({ login, senha, manterConectado });
  return { cli, resposta };
}

test('login persistente e acesso anterior ficam associados à sessão, sem expor token ou hash', async () => {
  const user = await criar('auth_historico');
  const primeiro = await entrar(user.login, user.senha, true);
  assert.equal(primeiro.resposta.status, 200);
  assert.match(primeiro.resposta.headers['set-cookie'][0], /Max-Age=/);
  assert.equal(primeiro.resposta.body.usuario.ultimoAcessoAnterior, null);
  assert.equal(primeiro.resposta.body.token, undefined);
  const segundo = await entrar(user.login, user.senha);
  assert.equal(segundo.resposta.status, 200);
  assert.ok(segundo.resposta.body.usuario.ultimoAcessoAnterior);
  assert.equal(segundo.resposta.headers['set-cookie'][0].includes('Max-Age='), false);
  const linha = db.prepare('SELECT manter_conectado, acesso_anterior_em FROM sessoes WHERE usuario_id=? ORDER BY id DESC LIMIT 1').get(user.id);
  assert.equal(linha.manter_conectado, 0);
  assert.ok(linha.acesso_anterior_em);
  assert.ok(db.prepare('SELECT ultimo_login_em FROM usuarios WHERE id=?').get(user.id).ultimo_login_em);
  assert.equal(config.auth.sessaoInatividadeMs, 7 * 86400000);
});

test('usuário vê apenas as próprias sessões, encerra outros dispositivos e o token deixa de autenticar', async () => {
  const user = await criar('auth_sessoes');
  const { cli: atual, resposta } = await entrar(user.login, user.senha);
  const { cli: outro } = await entrar(user.login, user.senha);
  const terceiro = await criar('auth_outro_usuario');
  const { cli: privado } = await entrar(terceiro.login, terceiro.senha);
  const lista = await atual.get('/auth/sessoes').expect(200);
  assert.equal(lista.body.sessoes.length, 2);
  assert.equal(lista.body.sessoes.filter((s) => s.atual).length, 1);
  assert.ok(lista.body.sessoes.every((s) => s.dispositivo && s.navegador && s.ultimaAtividade));
  const idDeOutro = (await privado.get('/auth/sessoes').expect(200)).body.sessoes[0].id;
  await atual.delete(`/auth/sessoes/${idDeOutro}`).expect(404);
  await atual.delete('/auth/sessoes/outras').expect(200).expect(({ body }) => assert.equal(body.encerradas, 1));
  await outro.get('/auth/eu').expect(401);
  await atual.get('/auth/eu').expect(200);
  assert.ok(resposta.headers['set-cookie'][0].includes('HttpOnly'));
});

test('troca de senha exige senha atual, libera primeiro acesso e invalida sessões anteriores', async () => {
  const user = await criar('auth_primeiro_acesso');
  db.prepare('UPDATE usuarios SET trocar_senha_proximo_login=1 WHERE id=?').run(user.id);
  const { cli: atual, resposta } = await entrar(user.login, user.senha);
  assert.equal(resposta.body.usuario.precisaConfigurarSenha, true);
  await atual.get('/chamados').expect(428).expect(({ body }) => assert.equal(body.codigo, 'SENHA_INICIAL_PENDENTE'));
  const { cli: anterior } = await entrar(user.login, user.senha);
  await atual.post('/auth/senha').send({ senhaAtual: 'errada', novaSenha: 'senhaNova123' }).expect(400);
  await atual.post('/auth/senha').send({ senhaAtual: user.senha, novaSenha: 'curta' }).expect(400);
  await atual.post('/auth/senha').send({ senhaAtual: user.senha, novaSenha: 'senhaNova123' }).expect(200);
  await atual.get('/auth/eu').expect(200).expect(({ body }) => assert.equal(body.usuario.precisaConfigurarSenha, false));
  await atual.get('/chamados').expect(200);
  await anterior.get('/auth/eu').expect(401);
  assert.notEqual(db.prepare('SELECT senha_hash FROM usuarios WHERE id=?').get(user.id).senha_hash, user.senha);
  const loginAntigo = await entrar(user.login, user.senha);
  assert.equal(loginAntigo.resposta.status, 401);
  assert.equal((await entrar(user.login, 'senhaNova123')).resposta.status, 200);
});

test('contas provisionadas pelo administrador exigem a troca de senha antes de acessar o sistema', async () => {
  const admin = await criar('auth_admin_provisionador', { cargo: 'admin' });
  const { cli: clienteAdmin } = await entrar(admin.login, admin.senha);
  const nova = await clienteAdmin.post('/admin/usuarios').send({ nome: 'Conta Primeiro Acesso', login: 'auth_provisionada', senha: 'senhaTemporaria123' }).expect(201);
  assert.equal(db.prepare('SELECT trocar_senha_proximo_login FROM usuarios WHERE id=?').get(nova.body.id).trocar_senha_proximo_login, 1);
  const { cli: clienteNovo, resposta } = await entrar('auth_provisionada', 'senhaTemporaria123');
  assert.equal(resposta.body.usuario.precisaConfigurarSenha, true);
  await clienteNovo.get('/chamados').expect(428);
  await clienteNovo.post('/auth/senha').send({ senhaAtual: 'senhaTemporaria123', novaSenha: 'senhaDefinitiva123' }).expect(200);
  await clienteNovo.get('/chamados').expect(200);
});

test('encerrar todas as sessões invalida também o cookie atual', async () => {
  const user = await criar('auth_encerrar_todas');
  const { cli } = await entrar(user.login, user.senha);
  await cli.delete('/auth/sessoes').send({ incluirAtual: true }).expect(204);
  await cli.get('/auth/eu').expect(401);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM sessoes WHERE usuario_id=?').get(user.id).n, 0);
});

test('bloqueio de login informa espera e aceita nova tentativa após expiração', async () => {
  const user = await criar('auth_bloqueio');
  const ip = `198.51.100.${Math.floor(Math.random() * 200) + 1}`;
  for (let i = 0; i < config.auth.maxFalhasPorLogin; i++) {
    await auth.login({ login: user.login, senha: 'senha-incorreta' }, { ip }).catch(() => {});
  }
  const bloqueado = await auth.login({ login: user.login, senha: user.senha }, { ip }).catch((erro) => erro);
  assert.equal(bloqueado.status, 429);
  assert.ok(bloqueado.detalhes.retryAfterMs > 0);
  db.prepare('DELETE FROM tentativas_login WHERE chave = ?').run(`login:${user.login}`);
  db.prepare('DELETE FROM tentativas_login WHERE chave = ?').run(`login:${user.login.toLocaleLowerCase('pt-BR')}`);
  db.prepare('DELETE FROM tentativas_login WHERE chave = ?').run(`ip:${ip}`);
  assert.equal((await auth.login({ login: user.login, senha: user.senha }, { ip })).usuario.login, user.login);
});
