import { CACHE_KEY, SNAPSHOT, fetchMetrics, parseCache, readStorage, totals, writeStorage } from './metrics.mjs';
import { criarCena } from './pontos.mjs?v=20261230a';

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

/* Faixas infinitas: andam por animação do navegador, que não engasga enquanto a página rola.
   Ao tocar, focar ou passar o mouse, o avanço vira rolagem comum, para a pessoa arrastar à vontade. */
const botaoPausa = document.querySelector('.pausa');
let pausado = false;
function rotularPausa() {
    botaoPausa.textContent = pausado ? (language === 'pt' ? 'Voltar a mover' : 'Resume motion') : (language === 'pt' ? 'Pausar movimento' : 'Pause motion');
}
function prepararEsteiras() {
    const parado = matchMedia('(prefers-reduced-motion: reduce)');
    const faixas = [...document.querySelectorAll('.esteira')].map((faixa, i) => {
        const lista = faixa.querySelector('ul'), trilho = document.createElement('div');
        trilho.className = 'trilho';
        faixa.append(trilho);
        trilho.append(lista);
        for (let n = 0; n < 2; n++) {
            const copia = lista.cloneNode(true);
            copia.setAttribute('aria-hidden', 'true');
            copia.querySelectorAll('a').forEach(link => { link.tabIndex = -1; });
            trilho.append(copia);
        }
        const contrario = i % 2 === 1;
        let animacao = null, espera = 0, dedo = false;
        const parar = () => {
            clearTimeout(espera);
            if (!animacao) return;
            const x = -new DOMMatrix(getComputedStyle(trilho).transform).m41;
            animacao.cancel(); animacao = null;
            faixa.scrollLeft += x;
        };
        const andar = () => {
            if (animacao || pausado || parado.matches || dedo || faixa.matches(':focus-visible, :has(:focus-visible)') || (matchMedia('(hover: hover)').matches && faixa.matches(':hover'))) return;
            const volta = lista.offsetWidth, de = faixa.scrollLeft % volta;
            const quadros = [{ transform: 'translateX(0)' }, { transform: 'translateX(-33.3333%)' }];
            animacao = trilho.animate(contrario ? quadros.reverse() : quadros, { duration: volta / 0.045, iterations: Infinity });
            animacao.currentTime = (contrario ? volta - de : de) / 0.045;
            faixa.scrollLeft = 0;
        };
        const voltar = tempo => { clearTimeout(espera); espera = setTimeout(andar, tempo); };
        const rato = acao => evento => { if (evento.pointerType === 'mouse') acao(); };
        faixa.addEventListener('pointerenter', rato(parar));
        faixa.addEventListener('pointerleave', rato(() => voltar(0)));
        faixa.addEventListener('focusin', parar);
        faixa.addEventListener('focusout', () => voltar(0));
        faixa.addEventListener('touchstart', () => { dedo = true; parar(); }, { passive: true });
        for (const fim of ['touchend', 'touchcancel']) faixa.addEventListener(fim, () => { dedo = false; voltar(1500); }, { passive: true });
        // o embalo do dedo continua depois de soltar: só volta a andar quando a rolagem para
        faixa.addEventListener('scroll', () => { if (!animacao) voltar(1500); }, { passive: true });
        andar();
        return { parar, andar };
    });
    const conferir = () => { botaoPausa.hidden = parado.matches; faixas.forEach(f => { f.parar(); f.andar(); }); };
    conferir();
    parado.addEventListener('change', conferir);
    botaoPausa.addEventListener('click', () => { pausado = !pausado; rotularPausa(); faixas.forEach(f => pausado ? f.parar() : f.andar()); });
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
