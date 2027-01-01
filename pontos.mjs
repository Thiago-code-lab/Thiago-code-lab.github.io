/* Cena da abertura: a foto vira pontos, um por dia de estudo ou trabalho, e eles se empilham em cada etapa.
   As posições do retrato vêm de arte/portfolio.py, no repositório Thiago-code-lab. */

const FOTO_LARGURA = 627;
const trecho = (p, de, ate) => { const t = Math.min(1, Math.max(0, (p - de) / (ate - de))); return t * t * (3 - 2 * t); };

/* Dias entre o primeiro dia da etapa e o último (ou hoje), contando os dois. */
export function dias(inicio, fim, hoje = new Date()) {
    const ultimo = fim ? Date.parse(fim) : Date.UTC(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
    return Math.round((ultimo - Date.parse(inicio)) / 864e5) + 1;
}

/* Preenche cada pilha de baixo para cima, com o mesmo espaço entre pontos em todas. */
export function empilhar(caixas, quantidades) {
    const largura = Math.min(...caixas.map(c => c.width)), altura = Math.min(...caixas.map(c => c.height));
    const maior = Math.max(...quantidades), chao = Math.min(...caixas.map(c => c.bottom));
    let passo = Math.min(14, Math.sqrt(largura * altura / maior));
    while (passo > 1 && Math.ceil(maior / Math.floor(largura / passo)) * passo > altura) passo -= 0.05;
    const colunas = Math.floor(largura / passo);
    const destinos = [];
    caixas.forEach((c, g) => {
        const x0 = c.left + (c.width - (colunas - 1) * passo) / 2;
        for (let i = 0; i < quantidades[g]; i++) destinos.push([x0 + (i % colunas) * passo, chao - passo / 2 - Math.floor(i / colunas) * passo]);
    });
    return { destinos, raio: passo * 0.38 };
}

export async function criarCena() {
    const raiz = document.documentElement;
    const cena = document.querySelector('.cena'), palco = document.querySelector('.palco'), tela = document.querySelector('.pontos');
    const foto = document.querySelector('.portrait'), hero = document.querySelector('.hero'), caminho = document.querySelector('.caminho');
    const pilhas = [...document.querySelectorAll('.pilha')];
    const quantidades = pilhas.map(e => dias(e.dataset.inicio, e.dataset.fim));
    const estudo = pilhas.map(e => e.dataset.tipo === 'estudo');
    const nav = document.querySelector('.site-header'), ctx = tela.getContext('2d');
    // no celular não há cena presa à rolagem: a abertura é uma capa e os dias viram barras de pontos
    const celular = matchMedia('(max-width: 640px)');
    let base = null;
    const parado = matchMedia('(prefers-reduced-motion: reduce)');
    let pontos = [], raioPilha = 3, largura = 0, altura = 0, viva = false, pedido = 0, atual = -1, antes = 0;
    const rato = { x: -1e4, y: -1e4, forca: 0 };

    async function carregar() {
        const resposta = await fetch('assets/retrato.bin');
        if (!resposta.ok) return;
        base = new Uint16Array(await resposta.arrayBuffer());
        preparar(base.length / 3);
        medir();
    }

    function preparar(modelos) {
        const total = quantidades.reduce((a, b) => a + b, 0);
        const etapa = quantidades.flatMap((n, i) => Array(n).fill(i));
        // sorteio fixo: qual ponto do rosto vai para qual lugar das pilhas
        let s = 9; const acaso = () => (s = (s * 16807) % 2147483647) / 2147483647;
        const ordem = Array.from({ length: total }, (_, i) => i);
        for (let i = total - 1; i > 0; i--) { const j = Math.floor(acaso() * (i + 1)); [ordem[i], ordem[j]] = [ordem[j], ordem[i]]; }
        pontos = ordem.map((destino, i) => ({ m: (i % modelos) * 3, destino, branco: estudo[etapa[destino]], atraso: acaso(), curva: acaso() - 0.5, dx: 0, dy: 0 }));
    }

    function medirCelular() {
        viva = false;
        raiz.classList.remove('com-pontos', 'viva');
        tela.hidden = true;
        for (const e of [foto, hero, caminho, nav]) e.style.cssText = '';
        pilhas.forEach((pilha, i) => {
            const colunas = Math.floor(pilha.clientWidth / 7);
            pilha.style.setProperty('--colunas', colunas);
            pilha.style.setProperty('--linhas', Math.floor(quantidades[i] / colunas));
            pilha.style.setProperty('--resto', quantidades[i] % colunas);
        });
    }

    function medir() {
        if (celular.matches) return medirCelular();
        if (!base) return;
        viva = !parado.matches && innerHeight >= 520;
        raiz.classList.add('com-pontos');
        raiz.classList.toggle('viva', viva);
        tela.hidden = false;
        for (const e of [foto, hero, caminho, nav]) e.style.cssText = '';
        const p = palco.getBoundingClientRect();
        largura = p.width; altura = p.height;
        const dpr = Math.min(2, devicePixelRatio || 1);
        tela.width = largura * dpr; tela.height = altura * dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const relativo = e => { const r = e.getBoundingClientRect(); return { left: r.left - p.left, bottom: r.bottom - p.top, top: r.top - p.top, width: r.width, height: r.height }; };
        if (viva) {
            // em tela baixa, a foto encolhe para não encostar nos botões
            const livre = altura - relativo(hero.querySelector('.actions')).bottom;
            if (foto.getBoundingClientRect().height > livre) foto.style.height = livre + 'px';
        }
        const f = relativo(foto), escala = f.width / FOTO_LARGURA;
        const { destinos, raio } = empilhar(pilhas.map(relativo), quantidades);
        raioPilha = raio;
        for (const o of pontos) {
            o.ax = f.left + base[o.m] / 64 * escala; o.ay = f.top + base[o.m + 1] / 64 * escala; o.ar = base[o.m + 2] / 64 * escala;
            [o.bx, o.by] = destinos[o.destino];
        }
        atual = -1;
        agendar();
    }

    function desenhar(agora) {
        pedido = 0;
        if (celular.matches || !base) return;
        const c = cena.getBoundingClientRect();
        const alvo = viva ? Math.min(1, Math.max(0, -c.top / (c.height - altura))) : 1;
        if (c.bottom < 0) { atual = alvo; return; }
        // a cena corre atrás da rolagem em vez de pular com ela: no celular, um deslize atravessa tudo de uma vez
        const passou = Math.min(50, agora - antes); antes = agora;
        atual = atual < 0 || Math.abs(alvo - atual) < 0.0008 ? alvo : atual + (alvo - atual) * (1 - Math.exp(-passou / 110));
        const p = atual;
        if (viva) {
            const some = 1 - trecho(p, 0.2, 0.38), surge = trecho(p, 0.66, 0.84);
            foto.style.opacity = 1 - trecho(p, 0.05, 0.2);
            hero.style.opacity = some; hero.style.visibility = some ? 'visible' : 'hidden';
            nav.style.opacity = some; nav.style.visibility = hero.style.visibility;
            caminho.style.opacity = surge; caminho.style.visibility = surge ? 'visible' : 'hidden';
        }
        ctx.clearRect(0, 0, largura, altura);
        const nasce = viva ? trecho(p, 0.02, 0.17) : 1;
        let mexendo = atual !== alvo;
        // os dias de estudo clareiam no caminho; um traçado por tom sai mais leve que um por ponto
        const tons = Array.from({ length: 9 }, () => new Path2D());
        if (nasce > 0) for (const o of pontos) {
            const t = trecho(p, 0.26 + o.atraso * 0.2, 0.62 + o.atraso * 0.2);
            const arco = Math.sin(t * Math.PI);
            const x = o.ax + (o.bx - o.ax) * t + arco * o.curva * 260, y = o.ay + (o.by - o.ay) * t - arco * (60 + o.atraso * 120);
            // o ponteiro empurra os pontos, e eles voltam ao lugar
            const ex = x - rato.x, ey = y - rato.y, d = Math.hypot(ex, ey) || 1, alcance = 90;
            const empurra = d < alcance ? (1 - d / alcance) * 46 : 0;
            o.dx += (ex / d * empurra - o.dx) * 0.16; o.dy += (ey / d * empurra - o.dy) * 0.16;
            if (Math.abs(ex / d * empurra - o.dx) + Math.abs(ey / d * empurra - o.dy) > 0.15) mexendo = true;
            const r = (o.ar + (raioPilha - o.ar) * t) * nasce;
            const tom = tons[o.branco ? Math.round(t * 8) : 0];
            tom.moveTo(x + o.dx + r, y + o.dy);
            tom.arc(x + o.dx, y + o.dy, r, 0, 6.2832);
        }
        tons.forEach((tom, i) => { ctx.fillStyle = `rgb(${21 + i * 29.25} ${20 + i * 29.375} ${26 + i * 28.625})`; ctx.fill(tom); });
        if (mexendo) agendar();
    }
    const agendar = () => { if (!pedido) pedido = requestAnimationFrame(desenhar); };

    if ('IntersectionObserver' in window && !parado.matches) {
        const surgir = new IntersectionObserver(vistas => vistas.forEach(({ isIntersecting, target }) => {
            if (isIntersecting) { target.querySelector('.pilha').classList.add('cheia'); surgir.unobserve(target); }
        }), { threshold: 0.2 });
        pilhas.forEach(pilha => { pilha.classList.add('vazia'); surgir.observe(pilha.parentElement); });
    }
    const comecar = () => celular.matches || base ? medir() : carregar();
    await comecar();
    celular.addEventListener('change', comecar);
    document.fonts?.ready.then(medir);
    addEventListener('scroll', agendar, { passive: true });
    let larguraAntes = innerWidth, alturaAntes = innerHeight;
    addEventListener('resize', () => {
        // no celular, a barra do navegador muda só a altura ao rolar: não vale refazer
        if (innerWidth === larguraAntes && Math.abs(innerHeight - alturaAntes) < 140) return;
        larguraAntes = innerWidth; alturaAntes = innerHeight; medir();
    });
    parado.addEventListener('change', medir);
    if (matchMedia('(hover: hover)').matches && !parado.matches) {
        palco.addEventListener('pointermove', e => { const r = palco.getBoundingClientRect(); rato.x = e.clientX - r.left; rato.y = e.clientY - r.top; agendar(); });
        palco.addEventListener('pointerleave', () => { rato.x = rato.y = -1e4; agendar(); });
    }
    const irAoCaminho = () => scrollTo({ top: viva ? cena.offsetTop + cena.offsetHeight - palco.offsetHeight : caminho.getBoundingClientRect().top + scrollY });
    document.querySelectorAll('a[href="#trajetoria"]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); history.pushState(null, '', '#trajetoria'); irAoCaminho(); }));
    if (location.hash === '#trajetoria') irAoCaminho();
    else if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
    return { medir };
}
