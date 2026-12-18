(() => {
  const root = document.getElementById('notificacoes');
  if (!root) return;
  const trigger = document.getElementById('alternarNotificacoes');
  const panel = document.getElementById('painelNotificacoes');
  const badge = document.getElementById('contadorNotificacoes');
  const list = document.getElementById('listaNotificacoes');
  const summary = document.getElementById('resumoNotificacoes');
  const allRead = document.getElementById('marcarTodasNotificacoes');
  let busy = false;
  const escape = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const date = (s) => {
    if (!s) return '';
    const d = new Date(/(?:Z|[+-]\d\d:?\d\d)$/i.test(s) ? s : `${s.replace(' ', 'T')}Z`);
    return Number.isNaN(d.getTime()) ? '' : new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' }).format(d);
  };
  async function atualizar() {
    if (busy) return;
    busy = true;
    try {
      const r = await fetch('/notificacoes', { credentials: 'include', cache: 'no-store' });
      if (r.status === 401 || r.status === 428) return;
      if (!r.ok) throw new Error('Falha ao consultar notificações');
      const { itens, naoLidas } = await r.json();
      badge.textContent = naoLidas > 99 ? '99+' : String(naoLidas);
      badge.hidden = !naoLidas;
      trigger.setAttribute('aria-label', `Notificações, ${naoLidas} não lidas`);
      summary.textContent = naoLidas ? `${naoLidas} não lida${naoLidas === 1 ? '' : 's'}` : 'Tudo em dia';
      allRead.disabled = naoLidas === 0;
      list.innerHTML = itens.length ? itens.map((n) => `<article class="notification-item ${n.lidaEm ? '' : 'is-unread'}" data-id="${n.id}" data-call="${n.chamadoId || ''}"><button type="button" class="notification-item__open"><span class="notification-item__title">${escape(n.titulo)}</span><span class="notification-item__message">${escape(n.mensagem)}</span><time>${escape(date(n.criadaEm))}</time></button>${!n.lidaEm ? `<button type="button" class="notification-item__read" aria-label="Marcar como lida">Marcar lida</button>` : ''}</article>`).join('') : '<p class="notifications__empty">Você não tem notificações.</p>';
    } catch { list.innerHTML = '<p class="notifications__empty">Não foi possível atualizar. Tente novamente.</p>'; }
    finally { busy = false; }
  }
  trigger.addEventListener('click', () => {
    const opening = panel.hidden;
    panel.hidden = !opening;
    trigger.setAttribute('aria-expanded', String(opening));
    if (opening) atualizar();
  });
  document.addEventListener('click', (e) => { if (!root.contains(e.target)) { panel.hidden = true; trigger.setAttribute('aria-expanded', 'false'); } });
  list.addEventListener('click', async (e) => {
    const row = e.target.closest('.notification-item');
    if (!row) return;
    const id = row.dataset.id;
    if (e.target.closest('.notification-item__read')) {
      await fetch(`/notificacoes/${id}/lida`, { method: 'PATCH', credentials: 'include' });
      return atualizar();
    }
    if (row.classList.contains('is-unread')) {
      await fetch(`/notificacoes/${id}/lida`, { method: 'PATCH', credentials: 'include' });
      await atualizar();
    }
    if (row.dataset.call) window.location.href = `home.html#chamado-${encodeURIComponent(row.dataset.call)}`;
  });
  allRead.addEventListener('click', async () => {
    allRead.disabled = true;
    await fetch('/notificacoes/lidas', { method: 'PATCH', credentials: 'include' });
    atualizar();
  });
  window.addEventListener('focus', atualizar);
  window.addEventListener('online', atualizar);
  window.setInterval(atualizar, 45000);
  atualizar();
})();
