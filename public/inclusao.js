let modoAlteracao = false;
let chamadoIdAtual = null;
let imagem1Alterada = false;
let imagem2Alterada = false;
let formularioPronto = false;
let leiturasPendentes = 0;
const botaoSalvar = document.getElementById('salvar');
botaoSalvar.disabled = true;

function atualizarEstadoBotaoSalvar() {
    botaoSalvar.disabled = !formularioPronto || leiturasPendentes > 0;
}

window.addEventListener('load', async () => {
    let usuario;
    try {
        const resposta = await fetch('/auth/eu', { credentials: 'include' });
        if (!resposta.ok) {
            window.location.href = 'inicial.html';
            return;
        }
        ({ usuario } = await resposta.json());
        if (usuario.precisaConfigurarSenha) {
            window.location.replace('conta.html?primeiroAcesso=1');
            return;
        }
    } catch {
        window.location.href = 'inicial.html';
        return;
    }

    const tituloSalvo = localStorage.getItem('titulo');
    if (tituloSalvo) document.getElementById('labelTitulo').textContent = tituloSalvo;
    else if (usuario.papel === 'usuario') document.getElementById('labelTitulo').textContent = 'Abrir solicitação';
    else document.getElementById('labelTitulo').textContent = 'Inclusão de Chamado';

    const seletorTipo = document.getElementById('Tipo');
    seletorTipo.disabled = false;
    const idDaUrl = new URLSearchParams(window.location.search).get('chamadoId');
    const idSalvo = idDaUrl ?? localStorage.getItem('chamadoId');

    if (idSalvo !== null && idSalvo !== '') {
        if (!/^\d+$/.test(idSalvo) || Number(idSalvo) < 1) {
            window.showToastOnNextPage('O identificador do chamado é inválido. Abra o chamado novamente pela listagem.', 'error');
            limparEstadoEdicao();
            window.location.href = 'home.html';
            return;
        }
        modoAlteracao = true;
        chamadoIdAtual = String(Number(idSalvo));
        try {
            const resposta = await fetch(`/chamados/${chamadoIdAtual}`, { credentials: 'include' });
            if (resposta.status === 401) {
                window.location.href = 'inicial.html';
                return;
            }
            const chamado = await resposta.json().catch(() => ({}));
            if (!resposta.ok) throw new Error(chamado.erro || 'Não foi possível carregar o chamado.');
            if (chamado.status !== 'aberto' || chamado.cancelado) throw new Error('Somente chamados abertos podem ser editados.');
            if (usuario.papel !== 'admin' && chamado.usuario?.id !== usuario.id) throw new Error('Você não tem permissão para editar este chamado.');

            if (usuario.papel !== 'admin') seletorTipo.disabled = true;
            document.getElementById('labelTitulo').textContent = 'Alteração de Chamado';
            document.getElementById('Nchamado').value = chamado.descricao || '';
            seletorTipo.value = chamado.setorResponsavel === 'TI' ? 'T.I' : (chamado.setorResponsavel || chamado.tipo || '');
            document.getElementById('Evento').value = chamado.evento || '';
            document.getElementById('Solicitacao').value = chamado.solicitacao || '';
            if (chamado.imagem1) {
                const imagem1 = document.getElementById('imagem1');
                imagem1.src = chamado.imagem1;
                imagem1.hidden = false;
            }
            if (chamado.imagem2) {
                const imagem2 = document.getElementById('imagem2');
                imagem2.src = chamado.imagem2;
                imagem2.hidden = false;
            }
        } catch (erro) {
            window.showToastOnNextPage(erro.message || 'Não foi possível carregar o chamado selecionado.', 'error');
            limparEstadoEdicao();
            window.location.href = 'home.html';
            return;
        }
    } else {
        if (tituloSalvo === 'Alteração de Chamado') {
            window.showToastOnNextPage('Não foi possível identificar o chamado que será editado. Abra-o novamente pela lista.', 'error');
            limparEstadoEdicao();
            window.location.href = 'home.html';
            return;
        }
        modoAlteracao = false;
    }
    formularioPronto = true;
    atualizarEstadoBotaoSalvar();
});

function limparEstadoEdicao() {
    localStorage.removeItem('titulo');
    localStorage.removeItem('chamadoId');
}

function configurarImagem(inputId, imagemId, marcarAlterada) {
    // O botão de anexo abre o mesmo seletor usado para carregar e pré-visualizar a imagem.
    const botaoAnexo = document.querySelector(`[data-input-imagem="${inputId}"]`);
    botaoAnexo.addEventListener('click', () => document.getElementById(inputId).click());
    document.getElementById(inputId).addEventListener('change', function() {
        const arquivo = this.files?.[0];
        if (!arquivo) return;
        const tiposPermitidos = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
        if (!tiposPermitidos.includes(arquivo.type)) {
            window.showToast('Formato não permitido. Use PNG, JPG, WEBP ou GIF.', 'warning');
            this.value = '';
            return;
        }
        if (arquivo.size > 5 * 1024 * 1024) {
            window.showToast('Cada imagem pode ter no máximo 5 MB.', 'warning');
            this.value = '';
            return;
        }
        leiturasPendentes++;
        atualizarEstadoBotaoSalvar();
        const leitor = new FileReader();
        leitor.onload = (evento) => {
            const imagem = document.getElementById(imagemId);
            imagem.src = evento.target.result;
            imagem.hidden = false;
            marcarAlterada();
            leiturasPendentes = Math.max(0, leiturasPendentes - 1);
            atualizarEstadoBotaoSalvar();
        };
        leitor.onerror = () => {
            window.showToast('Não foi possível carregar a imagem selecionada.', 'error');
            leiturasPendentes = Math.max(0, leiturasPendentes - 1);
            atualizarEstadoBotaoSalvar();
        };
        leitor.readAsDataURL(arquivo);
    });
}

configurarImagem('inputImagem1', 'imagem1', () => { imagem1Alterada = true; });
configurarImagem('inputImagem2', 'imagem2', () => { imagem2Alterada = true; });

function cancelar() {
    limparEstadoEdicao();
    window.location.href = 'home.html';
}
document.getElementById('cancelar').addEventListener('click', cancelar);

botaoSalvar.addEventListener('click', async () => {
    const tipo = document.getElementById('Tipo').value;
    const dados = {
        descricao: document.getElementById('Nchamado').value.trim(),
        tipo,
        setorResponsavel: tipo === 'T.I' ? 'TI' : (tipo === 'Manutenção' ? 'Manutenção' : null),
        evento: document.getElementById('Evento').value,
        solicitacao: document.getElementById('Solicitacao').value.trim(),
    };

    if (!dados.descricao || !dados.tipo || !dados.setorResponsavel) {
        window.showToast('Preencha a descrição e selecione um tipo/setor válido.', 'warning');
        return;
    }
    if (modoAlteracao && (!chamadoIdAtual || !/^\d+$/.test(chamadoIdAtual))) {
        window.showToast('Não foi possível identificar o chamado que será alterado. Volte à lista e abra o chamado novamente.', 'error');
        return;
    }

    if (!modoAlteracao || imagem1Alterada) dados.imagem1 = imagem1Alterada ? document.getElementById('imagem1').src : null;
    if (!modoAlteracao || imagem2Alterada) dados.imagem2 = imagem2Alterada ? document.getElementById('imagem2').src : null;

    atualizarEstadoBotaoSalvar();
    if (botaoSalvar.disabled) return;
    botaoSalvar.disabled = true;
    try {
        const resposta = await fetch(modoAlteracao ? `/chamados/${chamadoIdAtual}` : '/chamados', {
            method: modoAlteracao ? 'PUT' : 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify(dados),
        });
        const resultado = await resposta.json().catch(() => ({}));
        if (!resposta.ok) throw new Error((resultado.erros && resultado.erros.join('; ')) || resultado.erro || 'Erro ao salvar o chamado.');

        const idSalvo = modoAlteracao ? chamadoIdAtual : resultado.id;
        window.showToastOnNextPage(modoAlteracao ? 'Chamado atualizado com sucesso.' : 'Chamado criado com sucesso.', 'success');
        limparEstadoEdicao();
        window.location.href = modoAlteracao && idSalvo ? `home.html#chamado-${idSalvo}` : 'home.html';
    } catch (erro) {
        window.showToast(`Erro ao salvar: ${erro.message}`, 'error');
        console.error(erro);
    } finally {
        atualizarEstadoBotaoSalvar();
    }
});
