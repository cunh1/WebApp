const form = document.getElementById('formLogin');
const campoLogin = document.getElementById('nome');
const campoSenha = document.getElementById('senha');
const botao = document.getElementById('botao');
const erro = document.getElementById('erroLogin');
const status = document.getElementById('statusLogin');
const alternarSenha = document.getElementById('alternarSenha');

function mostrarErro(mensagem) {
    erro.textContent = mensagem;
    erro.hidden = false;
    status.textContent = '';
    (campoLogin.value.trim() ? campoSenha : campoLogin).focus();
}
function definirCarregamento(carregando) {
    botao.disabled = carregando;
    botao.setAttribute('aria-busy', String(carregando));
    botao.querySelector('.login-submit__label').textContent = carregando ? 'Verificando acesso…' : 'Entrar';
}

alternarSenha.addEventListener('click', () => {
    const mostrar = campoSenha.type === 'password';
    campoSenha.type = mostrar ? 'text' : 'password';
    alternarSenha.textContent = mostrar ? 'Ocultar' : 'Mostrar';
    alternarSenha.setAttribute('aria-label', mostrar ? 'Ocultar senha' : 'Mostrar senha');
    alternarSenha.setAttribute('aria-pressed', String(mostrar));
});

form.addEventListener('submit', async (evento) => {
    evento.preventDefault();
    erro.hidden = true;
    erro.textContent = '';
    if (!campoLogin.value.trim() || !campoSenha.value) {
        mostrarErro('Informe seu login e sua senha para continuar.');
        return;
    }
    definirCarregamento(true);
    try {
        const resposta = await fetch('/auth/login', {
            method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include',
            body: JSON.stringify({ login: campoLogin.value.trim(), senha: campoSenha.value,
                manterConectado: document.getElementById('manterConectado').checked }),
        });
        const dados = await resposta.json().catch(() => ({}));
        if (!resposta.ok) {
            const esperaSegundos = Math.max(1, Math.ceil((dados.retryAfterMs || 0) / 1000));
            const mensagem = resposta.status === 429 && dados.retryAfterMs
                ? `${dados.erro} Tente novamente em ${esperaSegundos < 60 ? `${esperaSegundos} s` : `${Math.ceil(esperaSegundos / 60)} min`}.`
                : (dados.erro || 'Não foi possível validar suas credenciais.');
            mostrarErro(mensagem);
            return;
        }
        status.textContent = 'Acesso autorizado. Abrindo o sistema…';
        await new Promise((resolve) => setTimeout(resolve, 180));
        window.location.replace(dados.usuario?.precisaConfigurarSenha ? 'conta.html?primeiroAcesso=1' : 'home.html');
    } catch {
        mostrarErro('Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.');
    } finally {
        if (!status.textContent) definirCarregamento(false);
    }
});

// Uma sessão válida é retomada sem ler nem gravar credenciais no navegador.
fetch('/auth/eu', { credentials: 'include' }).then(async (resposta) => {
    if (!resposta.ok) return;
    const dados = await resposta.json();
    window.location.replace(dados.usuario?.precisaConfigurarSenha ? 'conta.html?primeiroAcesso=1' : 'home.html');
}).catch(() => {});
