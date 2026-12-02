import { config } from './config.js';
import { db } from './db/connection.js';
import { migrar } from './db/migrate.js';
import { bootstrapPrimeiroAdmin } from './db/bootstrap-admin.js';
import { app } from './app.js';
import { logger, serializarErro } from './logger.js';

function registrarFalhaFatal(evento, erro) {
  logger.fatal({ event: evento, err: serializarErro(erro) }, 'Erro fatal; encerrando processo');
  logger.flush(() => {
    try { db.close(); } catch { /* O processo será encerrado mesmo se o banco já estiver fechado. */ }
    process.exit(1);
  });
}

process.on('uncaughtException', (erro) => registrarFalhaFatal('process.uncaught_exception', erro));
process.on('unhandledRejection', (erro) => registrarFalhaFatal('process.unhandled_rejection', erro));

const novas = migrar(db, config.pastaMigracoes);

const adminInicialCriado = await bootstrapPrimeiroAdmin(db);
if (adminInicialCriado) logger.info({ event: 'admin.bootstrap.created' }, 'Administrador inicial criado');
if (novas.length) logger.info({ event: 'database.migrations.applied', count: novas.length, migrations: novas }, 'Migrações aplicadas');

const servidor = app.listen(config.porta, () => {
  const endereco = servidor.address();
  logger.info({ event: 'server.started', port: typeof endereco === 'object' ? endereco.port : config.porta, environment: process.env.NODE_ENV || 'development' }, 'Servidor iniciado');
});

let encerrando = false;
function encerrar(sinal) {
  if (encerrando) return;
  encerrando = true;
  logger.info({ event: 'server.shutdown.started', signal: sinal }, 'Encerramento solicitado');
  servidor.close(() => {
    db.close();
    logger.info({ event: 'server.shutdown.completed', signal: sinal }, 'Servidor encerrado');
    logger.flush(() => process.exit(0));
  });
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on('SIGTERM', () => encerrar('SIGTERM'));
process.on('SIGINT', () => encerrar('SIGINT'));
