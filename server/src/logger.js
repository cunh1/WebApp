import pino from 'pino';

function opcoesLogger({ ambiente, nivel, pretty }) {
  const ambienteAtual = ambiente || (process.env.VERCEL === '1' ? 'production' : process.env.NODE_ENV) || 'development';
  const desenvolvimento = ambienteAtual !== 'production';
  return {
    level: nivel || process.env.LOG_LEVEL || (desenvolvimento ? 'debug' : 'info'),
    base: { service: 'webapp-seiren', environment: ambienteAtual },
    timestamp: pino.stdTimeFunctions.isoTime,
    redact: {
      paths: [
        'password', 'senha', 'senha_hash', 'token', 'tokenSessao', 'cookie', 'authorization',
        'set-cookie', 'body', 'headers', 'imagem1', 'imagem2', 'descricao', 'solicitacao',
        'req.headers.authorization', 'req.headers.cookie', 'req.headers["set-cookie"]',
        'res.headers["set-cookie"]', 'req.body', 'res.body',
      ],
      censor: '[REDACTED]',
    },
    ...(pretty && desenvolvimento ? {
      transport: {
        target: 'pino-pretty',
        options: { colorize: true, translateTime: 'SYS:standard', ignore: 'pid,hostname' },
      },
    } : {}),
  };
}

export function criarLogger({ ambiente, nivel, pretty = false, destino } = {}) {
  return destino
    ? pino(opcoesLogger({ ambiente, nivel, pretty }), destino)
    : pino(opcoesLogger({ ambiente, nivel, pretty }));
}

export function serializarErro(erro) {
  if (!(erro instanceof Error)) return { type: typeof erro };
  return {
    type: erro.name,
    ...(typeof erro.code === 'string' ? { code: erro.code } : {}),
    ...(typeof erro.stack === 'string' ? { stack: erro.stack.split('\n').slice(1).join('\n') } : {}),
  };
}

const desenvolvimento = process.env.NODE_ENV !== 'production' && process.env.VERCEL !== '1';
export const logger = criarLogger({ pretty: desenvolvimento && process.env.LOG_PRETTY !== 'false' });
