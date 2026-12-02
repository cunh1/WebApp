import { randomUUID } from 'node:crypto';
import { logger } from '../logger.js';

export function rotaDaRequisicao(req) {
  if (req.route?.path) {
    let baseUrl = req.baseUrl || '';
    const caminho = req.originalUrl ? new URL(req.originalUrl, 'http://localhost').pathname : '';
    if (!baseUrl && typeof req.route.path === 'string' && caminho.endsWith(req.route.path)) {
      baseUrl = caminho.slice(0, -req.route.path.length);
    }
    return `${baseUrl}${req.route.path}` || '/';
  }
  return req.baseUrl || 'unmatched';
}

export function criarMiddlewareRequisicoes(log = logger, gerarId = randomUUID) {
  return function logarRequisicoes(req, res, next) {
    req.id = gerarId();
    res.setHeader('X-Request-Id', req.id);
    const inicio = process.hrtime.bigint();

    res.once('finish', () => {
      const duracaoMs = Number(process.hrtime.bigint() - inicio) / 1e6;
      const rota = rotaDaRequisicao(req);
      const falhaLogin = rota === '/auth/login' && res.statusCode >= 400;
      const nivel = res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info';
      log[nivel]({
        event: falhaLogin ? 'auth.failure' : 'http.request.completed',
        requestId: req.id,
        method: req.method,
        route: rota,
        statusCode: res.statusCode,
        durationMs: Number(duracaoMs.toFixed(1)),
      }, falhaLogin ? 'Falha de autenticação' : 'Requisição concluída');
    });

    next();
  };
}

export const logarRequisicoes = criarMiddlewareRequisicoes();
