import { Router } from 'express';
import { config } from '../config.js';
import * as auth from '../auth/servico.js';
import { exigirAutenticacao, exigirLogin } from '../middlewares/autenticacao.js';
import * as sessoes from '../auth/sessoes.js';

const router = Router();
const contexto = (req) => ({ ip: req.ip, userAgent: req.get('user-agent')?.slice(0, 300) });
const opcoesCookie = { httpOnly: true, secure: config.producao, sameSite: 'lax', path: '/' };

router.post('/login', async (req, res) => {
  const { token, usuario, manterConectado } = await auth.login(req.body ?? {}, contexto(req));
  const cookie = { ...opcoesCookie };
  if (manterConectado) cookie.maxAge = config.auth.sessaoMaxMs;
  res.cookie(config.auth.nomeCookie, token, cookie);
  res.json({ usuario });
});

router.post('/logout', (req, res) => {
  if (req.tokenSessao) auth.logout(req.tokenSessao);
  res.clearCookie(config.auth.nomeCookie, opcoesCookie);
  res.status(204).end();
});

router.get('/eu', exigirAutenticacao, (req, res) => {
  res.json({ usuario: req.usuario });
});

router.post('/senha', exigirAutenticacao, async (req, res) => {
  await auth.alterarSenha({ usuarioId: req.usuario.id, sessaoId: req.sessaoId,
    senhaAtual: req.body?.senhaAtual, novaSenha: req.body?.novaSenha });
  res.json({ mensagem: 'Senha atualizada com sucesso.' });
});

router.get('/sessoes', exigirLogin, (req, res) => {
  res.json({ sessoes: sessoes.listarSessoes(req.usuario.id, req.sessaoId) });
});

router.delete('/sessoes/outras', exigirLogin, (req, res) => {
  const encerradas = sessoes.encerrarOutrasSessoes(req.usuario.id, req.sessaoId);
  res.json({ encerradas });
});

router.delete('/sessoes/:id', exigirAutenticacao, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1 || !sessoes.encerrarSessaoDoUsuario(req.usuario.id, id)) {
    return res.status(404).json({ erro: 'Sessão não encontrada.' });
  }
  if (id === req.sessaoId) res.clearCookie(config.auth.nomeCookie, opcoesCookie);
  res.status(204).end();
});

router.delete('/sessoes', exigirLogin, (req, res) => {
  if (req.body?.incluirAtual !== true) {
    return res.json({ encerradas: sessoes.encerrarOutrasSessoes(req.usuario.id, req.sessaoId), sessaoAtualPreservada: true });
  }
  sessoes.encerrarTodasSessoes(req.usuario.id);
  res.clearCookie(config.auth.nomeCookie, opcoesCookie);
  res.status(204).end();
});

export default router;
