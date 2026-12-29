import { CACHE_KEY, SNAPSHOT, fetchMetrics, parseCache, readStorage, totals, writeStorage } from './metrics.mjs';
import { criarCena } from './pontos.mjs?v=20261229';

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
    renderMetrics();
    cena?.medir();
}

/* As artes começam a se mover quando aparecem na tela, não quando a página abre. */
const enderecos = arte => {
    const base = 'assets/artes/' + arte.dataset.arte + (language === 'en' && 'traduz' in arte.dataset ? '-en' : '');
    return [base + '-celular.svg', base + '.svg'];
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

async function refreshMetrics() {
    if (cached) return;
    try {
        metrics = await fetchMetrics();
        writeStorage(storage, CACHE_KEY, JSON.stringify(metrics));
        renderMetrics();
        cena?.atualizar(metrics.repos);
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
criarCena(metrics.repos).then(pronta => { cena = pronta; cena?.atualizar(metrics.repos); }).catch(() => { /* Sem a cena, a foto e os guias continuam visíveis. */ });
refreshMetrics();
