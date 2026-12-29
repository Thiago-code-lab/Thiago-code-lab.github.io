import { CACHE_KEY, SNAPSHOT, fetchMetrics, parseCache, readStorage, totals, writeStorage } from './metrics.mjs';

const storage = {
    getItem: key => window.localStorage.getItem(key),
    setItem: (key, value) => window.localStorage.setItem(key, value),
};
const languageButton = document.querySelector('.lang-toggle');
const cached = parseCache(readStorage(storage, CACHE_KEY));
let metrics = cached || SNAPSHOT;
let language = 'pt';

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
    renderMetrics();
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
refreshMetrics();
