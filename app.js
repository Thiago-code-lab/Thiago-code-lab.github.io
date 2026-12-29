import { CACHE_KEY, SNAPSHOT, fetchMetrics, parseCache, readStorage, totals, writeStorage } from './metrics.mjs';
import { criarCena } from './pontos.mjs?v=20261229d';

const storage = {
    getItem: key => window.localStorage.getItem(key),
    setItem: (key, value) => window.localStorage.setItem(key, value),
};
const languageButton = document.querySelector('.lang-toggle');
const cached = parseCache(readStorage(storage, CACHE_KEY));
let metrics = cached || SNAPSHOT;
let language = 'pt';
let cena = null;

const locale = () => language === 'pt' ? 'pt-BR' : 'en-US';

function renderMetrics() {
    const values = { ...metrics.repos, total: totals(metrics.repos) };
    document.querySelectorAll('[data-metric]').forEach(element => {
        const [key, type] = element.dataset.metric.split('-');
        element.textContent = values[key][type].toLocaleString(locale());
    });
    const date = new Date(metrics.date).toLocaleDateString(locale(), { timeZone: 'UTC' });
    document.querySelector('[data-metrics-date]').textContent = 'GitHub, ' + date;
}

function setLanguage(next) {
    language = next === 'en' ? 'en' : 'pt';
    const suffix = language === 'pt' ? 'Pt' : 'En';
    document.documentElement.lang = locale();
    document.querySelectorAll('[data-pt][data-en]').forEach(element => { element.textContent = element.dataset[language]; });
    document.querySelectorAll('[data-aria-pt]').forEach(element => element.setAttribute('aria-label', element.dataset['aria' + suffix]));
    document.querySelectorAll('[data-alt-pt]').forEach(element => { element.alt = element.dataset['alt' + suffix]; });
    languageButton.textContent = language === 'pt' ? 'English' : 'Português';
    languageButton.setAttribute('aria-label', language === 'pt' ? 'Change language to English' : 'Mudar idioma para português');
    document.querySelectorAll('.arte[data-ligada]').forEach(mostrarArte);
    rotularPausa();
    renderMetrics();
    cena?.medir();
}

/* As artes começam a se mover quando aparecem na tela, não quando a página abre. */
const enderecos = arte => {
    const base = 'assets/artes/' + arte.dataset.arte + (language === 'en' && 'traduz' in arte.dataset ? '-en' : '');
    return [base + '-celular.svg', base + ('celular' in arte.dataset ? '-celular.svg' : '.svg')];
};
function mostrarArte(arte) {
    const [celular, grande] = enderecos(arte);
    arte.dataset.ligada = '';
    arte.querySelector('source').srcset = celular;
    arte.querySelector('img').src = grande;
}
function prepararArtes() {
    if (!('IntersectionObserver' in window)) return;
    const vazio = 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22/%3E';
    const observador = new IntersectionObserver(entradas => entradas.forEach(({ isIntersecting, target }) => {
        if (!isIntersecting) return;
        observador.unobserve(target);
        mostrarArte(target);
    }), { threshold: 0.2 });
    document.querySelectorAll('.arte').forEach(arte => {
        if (arte.getBoundingClientRect().top < innerHeight) return mostrarArte(arte);
        arte.querySelector('source').srcset = vazio;
        arte.querySelector('img').src = vazio;
        observador.observe(arte);
    });
}

/* "Quem é esse cara?": uma resposta por vez, conforme quem está lendo. */
function prepararPublicos() {
    const grupo = document.querySelector('.publicos'), botoes = [...grupo.querySelectorAll('button')];
    const mostrar = escolhido => botoes.forEach(botao => {
        botao.setAttribute('aria-pressed', botao === escolhido);
        document.getElementById(botao.getAttribute('aria-controls')).hidden = botao !== escolhido;
    });
    grupo.hidden = false;
    botoes.forEach(botao => botao.addEventListener('click', () => mostrar(botao)));
    mostrar(botoes[0]);
}

/* Currículo: escolha de área e idioma sem sair do lugar. Sem JavaScript, o link leva à lista na página. */
function prepararCurriculo() {
    const janela = document.getElementById('curriculo');
    if (!janela.showModal) return;
    document.querySelectorAll('.abre-curriculo').forEach(link => link.addEventListener('click', evento => { evento.preventDefault(); janela.showModal(); }));
    janela.addEventListener('click', evento => { if (evento.target === janela) janela.close(); });
}

/* Faixas infinitas: rolam sozinhas, param com o ponteiro ou o foco e aceitam arrastar. */
const botaoPausa = document.querySelector('.pausa');
let pausado = false;
function rotularPausa() {
    botaoPausa.textContent = pausado ? (language === 'pt' ? 'Voltar a mover' : 'Resume motion') : (language === 'pt' ? 'Pausar movimento' : 'Pause motion');
}
function prepararEsteiras() {
    const parado = matchMedia('(prefers-reduced-motion: reduce)');
    const faixas = [...document.querySelectorAll('.esteira')].map((faixa, i) => {
        const lista = faixa.querySelector('ul'), copia = lista.cloneNode(true);
        copia.setAttribute('aria-hidden', 'true');
        copia.querySelectorAll('a').forEach(link => { link.tabIndex = -1; });
        faixa.append(copia);
        const estado = { faixa, lista, sentido: i % 2 ? -1 : 1, x: i % 2 ? lista.offsetWidth : 0, preso: false, visivel: false, volta: 0 };
        faixa.scrollLeft = estado.x;
        const prender = () => { clearTimeout(estado.volta); estado.preso = true; };
        const soltar = espera => { clearTimeout(estado.volta); estado.volta = setTimeout(() => { estado.preso = faixa.matches(':hover, :focus-within') && matchMedia('(hover: hover)').matches; }, espera); };
        faixa.addEventListener('pointerenter', prender);
        faixa.addEventListener('pointerleave', () => soltar(0));
        faixa.addEventListener('focusin', prender);
        faixa.addEventListener('focusout', () => soltar(0));
        faixa.addEventListener('touchstart', prender, { passive: true });
        faixa.addEventListener('touchend', () => soltar(1500), { passive: true });
        new IntersectionObserver(([entrada]) => { estado.visivel = entrada.isIntersecting; if (estado.visivel) girar(); }).observe(faixa);
        return estado;
    });
    let pedido = 0, antes = 0;
    function passo(agora) {
        const tempo = Math.min(50, agora - antes); antes = agora; pedido = 0;
        for (const e of faixas) {
            if (!e.visivel) continue;
            const volta = e.lista.offsetWidth;
            if (Math.abs(e.faixa.scrollLeft - e.x) > 2) e.x = e.faixa.scrollLeft; // a pessoa arrastou
            if (!e.preso && !pausado && !parado.matches) e.x += e.sentido * tempo * 0.045;
            if (e.x >= volta) e.x -= volta; else if (e.x <= 0) e.x += volta;
            if (Math.abs(e.faixa.scrollLeft - e.x) > 0.4) e.faixa.scrollLeft = e.x;
        }
        if (faixas.some(e => e.visivel)) pedido = requestAnimationFrame(passo);
    }
    function girar() { if (!pedido) { antes = performance.now(); pedido = requestAnimationFrame(passo); } }
    botaoPausa.hidden = parado.matches;
    parado.addEventListener('change', () => { botaoPausa.hidden = parado.matches; });
    botaoPausa.addEventListener('click', () => { pausado = !pausado; rotularPausa(); });
}

async function refreshMetrics() {
    if (cached) return;
    try {
        metrics = await fetchMetrics();
        writeStorage(storage, CACHE_KEY, JSON.stringify(metrics));
        renderMetrics();
    } catch { /* Sem resposta do GitHub, ficam os números e a data já exibidos. */ }
}

const preferred = new URLSearchParams(window.location.search).get('lang');
setLanguage(preferred || readStorage(storage, 'portfolio-language'));
languageButton.hidden = false;
languageButton.addEventListener('click', () => {
    setLanguage(language === 'pt' ? 'en' : 'pt');
    writeStorage(storage, 'portfolio-language', language);
});
document.getElementById('year').textContent = new Date().getFullYear();
prepararArtes();
prepararPublicos();
prepararCurriculo();
prepararEsteiras();
criarCena().then(pronta => { cena = pronta; }).catch(() => { /* Sem a cena, a foto e a trajetória continuam visíveis. */ });
refreshMetrics();
