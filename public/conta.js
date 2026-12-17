const feedback = document.getElementById('accountFeedback');
const sessoesBox = document.getElementById('listaSessoes');
let usuarioAtual;

function avisar(mensagem, tipo = 'sucesso') {
  feedback.textContent = mensagem;
  feedback.dataset.tipo = tipo;
}
function dataLegivel(valor) {
  if (!valor) return 'Sem registro';
  const data = new Date(`${valor.replace(' ', 'T')}Z`);
  return Number.isNaN(data.valueOf()) ? 'Data indisponível' : new Intl.DateTimeFormat('pt-BR', { dateStyle: 'medium', timeStyle: 'short' }).format(data);
}
async function requisicao(url, opcoes = {}) {
  const resposta = await fetch(url, { credentials: 'include', ...opcoes,
    headers: { ...(opcoes.body ? { 'Content-Type': 'application/json' } : {}), ...opcoes.headers } });
  if (resposta.status === 401) { window.location.replace('inicial.html'); throw new Error('Sua sessão expirou. Entre novamente.'); }
  const dados = resposta.status === 204 ? {} : await resposta.json().catch(() => ({}));
  if (!resposta.ok) throw new Error(dados.erro || 'Não foi possível concluir a operação.');
  return dados;
}
function desenharSessoes(sessoes) {
  sessoesBox.replaceChildren();
  if (!sessoes.length) {
    const vazio = document.createElement('p'); vazio.className = 'account-empty'; vazio.textContent = 'Não há sessões ativas para exibir.';
    sessoesBox.append(vazio); return;
  }
  for (const sessao of sessoes) {
    const card = document.createElement('article'); card.className = 'account-session';
    const topo = document.createElement('div'); topo.className = 'account-session__top';
    const nome = document.createElement('strong'); nome.textContent = `${sessao.dispositivo} · ${sessao.navegador}`;
    topo.append(nome);
    if (sessao.atual) { const atual = document.createElement('span'); atual.className = 'account-current'; atual.textContent = 'Este dispositivo'; topo.append(atual); }
    const info = document.createElement('p'); info.textContent = `Acesso em ${dataLegivel(sessao.criadaEm)} · Atividade ${dataLegivel(sessao.ultimaAtividade)}`;
    const lembrar = document.createElement('p'); lembrar.className = 'account-session__remember'; lembrar.textContent = sessao.manterConectado ? 'Sessão persistente neste dispositivo' : 'Expira após período de inatividade';
    card.append(topo, info, lembrar);
    const fechar = document.createElement('button'); fechar.type = 'button'; fechar.className = 'account-session__close';
    fechar.textContent = sessao.atual ? 'Encerrar esta sessão' : 'Encerrar sessão';
    fechar.addEventListener('click', async () => {
      if (!window.confirm(sessao.atual ? 'Você será desconectado deste dispositivo. Continuar?' : 'Encerrar o acesso neste dispositivo?')) return;
      try {
        await requisicao(`/auth/sessoes/${sessao.id}`, { method: 'DELETE' });
        if (sessao.atual) window.location.replace('inicial.html');
        else { avisar('Sessão encerrada.'); await carregarSessoes(); }
      } catch (erro) { avisar(erro.message, 'erro'); }
    });
    card.append(fechar); sessoesBox.append(card);
  }
}
async function carregarSessoes() {
  const dados = await requisicao('/auth/sessoes');
  desenharSessoes(dados.sessoes || []);
}

async function iniciar() {
  try {
    const dados = await requisicao('/auth/eu');
    usuarioAtual = dados.usuario;
    document.getElementById('accountName').textContent = `Olá, ${usuarioAtual.nome}`;
    document.getElementById('ultimoAcesso').textContent = usuarioAtual.ultimoAcessoAnterior
      ? `Seu último acesso foi em ${dataLegivel(usuarioAtual.ultimoAcessoAnterior)}.`
      : 'Este é seu primeiro acesso registrado.';
    if (usuarioAtual.precisaConfigurarSenha) {
      document.getElementById('avisoPrimeiroAcesso').hidden = false;
      document.getElementById('painelSessoes').hidden = true;
      document.getElementById('senhaAtual').focus();
    } else await carregarSessoes();
  } catch (erro) { if (erro.message) avisar(erro.message, 'erro'); }
}

document.getElementById('formSenha').addEventListener('submit', async (evento) => {
  evento.preventDefault();
  const senhaAtual = document.getElementById('senhaAtual').value;
  const novaSenha = document.getElementById('novaSenha').value;
  const confirmarSenha = document.getElementById('confirmarSenha').value;
  if (novaSenha !== confirmarSenha) { avisar('A confirmação não corresponde à nova senha.', 'erro'); return; }
  const botao = document.getElementById('salvarSenha'); botao.disabled = true;
  try {
    const dados = await requisicao('/auth/senha', { method: 'POST', body: JSON.stringify({ senhaAtual, novaSenha }) });
    document.getElementById('formSenha').reset();
    document.getElementById('avisoPrimeiroAcesso').hidden = true;
    document.getElementById('painelSessoes').hidden = false;
    avisar(dados.mensagem || 'Senha atualizada.');
    await carregarSessoes();
  } catch (erro) { avisar(erro.message, 'erro'); }
  finally { botao.disabled = false; }
});

document.getElementById('encerrarOutras').addEventListener('click', async () => {
  try {
    const dados = await requisicao('/auth/sessoes/outras', { method: 'DELETE' });
    avisar(`${dados.encerradas} ${dados.encerradas === 1 ? 'sessão encerrada' : 'sessões encerradas'}.`);
    await carregarSessoes();
  } catch (erro) { avisar(erro.message, 'erro'); }
});
document.getElementById('encerrarTodas').addEventListener('click', async () => {
  if (!window.confirm('Todas as sessões, inclusive esta, serão encerradas. Você precisará entrar novamente. Continuar?')) return;
  try {
    await requisicao('/auth/sessoes', { method: 'DELETE', body: JSON.stringify({ incluirAtual: true }) });
    window.location.replace('inicial.html');
  } catch (erro) { avisar(erro.message, 'erro'); }
});
iniciar();
