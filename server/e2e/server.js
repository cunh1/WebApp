/** Inicia a app somente depois que globalSetup configurou e migrou o SQLite isolado. */
export async function iniciarServidorTeste(porta = 4175) {
  const { app } = await import('../src/app.js');
  return new Promise((resolve, reject) => {
    const servidor = app.listen(porta, '127.0.0.1', () => resolve(servidor));
    servidor.once('error', reject);
  });
}
