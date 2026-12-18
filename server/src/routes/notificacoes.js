import { Router } from 'express';
import { exigirLogin } from '../middlewares/autenticacao.js';
import * as notificacoes from '../repositories/notificacoes.js';

const router = Router();
router.use(exigirLogin);
router.get('/', (req, res) => {
  const usuarioId = req.usuario.id;
  const itens = notificacoes.listar(usuarioId);
  res.setHeader('Cache-Control', 'no-store');
  res.json({ itens, naoLidas: notificacoes.contarNaoLidas(usuarioId) });
});
router.patch('/lidas', (req, res) => {
  const usuarioId = req.usuario.id;
  res.json({ atualizadas: notificacoes.marcarTodasLidas(usuarioId), naoLidas: 0 });
});
router.patch('/:id/lida', (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ erro: 'Notificação inválida.' });
  const usuarioId = req.usuario.id;
  const alteradas = notificacoes.marcarLida(usuarioId, id);
  if (!alteradas && !notificacoes.pertenceAoUsuario(usuarioId, id)) {
    return res.status(404).json({ erro: 'Notificação não encontrada.' });
  }
  res.json({ ok: true, naoLidas: notificacoes.contarNaoLidas(usuarioId) });
});
export default router;
