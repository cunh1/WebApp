import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { Writable } from 'node:stream';
import express from 'express';
import { criarLogger, serializarErro } from '../src/logger.js';
import { criarMiddlewareRequisicoes } from '../src/middlewares/log.js';

function capturarLogs(nivel = 'debug') {
  const linhas = [];
  const destino = new Writable({
    write(chunk, encoding, callback) {
      linhas.push(chunk.toString());
      callback();
    },
  });
  const logger = criarLogger({ ambiente: 'production', ...(nivel ? { nivel } : {}), destino });
  return { logger, linhas };
}

function simularRequisicao({ method = 'GET', route = '/saude', baseUrl = '', statusCode = 200 } = {}) {
  const { logger, linhas } = capturarLogs();
  const req = {
    method,
    route: { path: route },
    baseUrl,
    originalUrl: `${baseUrl}${route}`,
    body: { senha: 'senha-super-secreta', descricao: 'chamado privado' },
    headers: { cookie: 'sid=token-de-sessao', authorization: 'Bearer token-secreto' },
  };
  const res = new EventEmitter();
  res.statusCode = statusCode;
  res.setHeader = (nome, valor) => { res.headers ??= {}; res.headers[nome.toLowerCase()] = valor; };
  const middleware = criarMiddlewareRequisicoes(logger, () => '123e4567-e89b-42d3-a456-426614174000');
  middleware(req, res, () => {});
  res.emit('finish');
  logger.flush();
  return { req, res, linhas };
}

test('requisição: define request ID e registra método, rota, status e duração em JSON', () => {
  const { res, linhas } = simularRequisicao({ method: 'GET', route: '/saude' });
  assert.equal(res.headers['x-request-id'], '123e4567-e89b-42d3-a456-426614174000');
  assert.equal(linhas.length, 1, 'uma única linha de acesso por requisição');
  const log = JSON.parse(linhas[0]);
  assert.equal(log.event, 'http.request.completed');
  assert.equal(log.requestId, res.headers['x-request-id']);
  assert.equal(log.method, 'GET');
  assert.equal(log.route, '/saude');
  assert.equal(log.statusCode, 200);
  assert.equal(typeof log.durationMs, 'number');
});

test('request ID e logs acompanham requisições HTTP reais bem-sucedidas e com erro', async () => {
  const { logger, linhas } = capturarLogs();
  const app = express();
  app.use(criarMiddlewareRequisicoes(logger));
  app.get('/ok', (req, res) => res.json({ ok: true }));
  app.get('/erro', (req, res) => res.status(400).json({ erro: 'Requisição inválida' }));
  const servidor = await new Promise((resolve) => {
    const instance = app.listen(0, () => resolve(instance));
  });

  try {
    const base = `http://127.0.0.1:${servidor.address().port}`;
    const sucesso = await fetch(`${base}/ok`);
    const falha = await fetch(`${base}/erro`);
    const logs = linhas.map((linha) => JSON.parse(linha));

    assert.equal(sucesso.status, 200);
    assert.match(sucesso.headers.get('x-request-id'), /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
    assert.equal(falha.status, 400);
    assert.match(falha.headers.get('x-request-id'), /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i);
    assert.equal(logs.length, 2);
    assert.deepEqual(logs.map((log) => [log.route, log.statusCode]), [['/ok', 200], ['/erro', 400]]);
    assert.equal(new Set(logs.map((log) => log.requestId)).size, 2);
  } finally {
    await new Promise((resolve, reject) => servidor.close((erro) => erro ? reject(erro) : resolve()));
  }
});

test('falha de login gera um evento de autenticação sem registrar dados sensíveis', () => {
  const { linhas } = simularRequisicao({ method: 'POST', route: '/login', baseUrl: '/auth', statusCode: 401 });
  assert.equal(linhas.length, 1, 'o evento de autenticação substitui, em vez de duplicar, o acesso genérico');
  const texto = linhas[0];
  const log = JSON.parse(texto);
  assert.equal(log.event, 'auth.failure');
  assert.equal(log.route, '/auth/login');
  assert.equal(log.statusCode, 401);
  for (const valorSecreto of ['senha-super-secreta', 'chamado privado', 'sid=token-de-sessao', 'Bearer token-secreto']) {
    assert.equal(texto.includes(valorSecreto), false);
  }
});

test('logger mascara campos secretos e serializa erros sem mensagens que possam conter dados enviados', () => {
  const { logger, linhas } = capturarLogs();
  logger.error({
    senha: 'senha-super-secreta',
    req: { headers: { cookie: 'sid=token-de-sessao', authorization: 'Bearer token-secreto' }, body: { descricao: 'chamado privado' } },
  }, 'Evento seguro');
  const erroSeguro = serializarErro(new Error('senha-super-secreta e chamado privado'));
  logger.error({ err: erroSeguro }, 'Erro inesperado');
  logger.flush();

  assert.equal(linhas.length, 2);
  assert.equal(linhas.join('').includes('senha-super-secreta'), false);
  assert.equal(linhas.join('').includes('token-de-sessao'), false);
  assert.equal(linhas.join('').includes('token-secreto'), false);
  assert.equal(linhas.join('').includes('chamado privado'), false);
  assert.equal('message' in erroSeguro, false);
});

test('ambiente de produção usa JSON e nível info por padrão', () => {
  const { logger, linhas } = capturarLogs(null);
  assert.equal(logger.level, 'info');
  logger.info({ event: 'test.production' }, 'Formato estruturado');
  logger.flush();
  assert.equal(JSON.parse(linhas[0]).event, 'test.production');
});
