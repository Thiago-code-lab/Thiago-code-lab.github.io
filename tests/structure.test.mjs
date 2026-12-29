import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SNAPSHOT, totals } from '../metrics.mjs';
import { dias, empilhar } from '../pontos.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
const tags = [...html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, '').matchAll(/<\/?[a-z][^>]*>/gi)].map(match => match[0]);
const attributes = tag => Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map(match => [match[1], match[2]]));
const nodes = tags.filter(tag => !tag.startsWith('</')).map(tag => ({ tag, attrs: attributes(tag) }));

test('HTML nesting, unique IDs and one H1', () => {
    const stack = [];
    const voids = new Set(['meta', 'link', 'img', 'br', 'hr', 'input', 'source']);
    for (const tag of tags) {
        const name = tag.match(/^<\/?([\w-]+)/)[1].toLowerCase();
        if (voids.has(name) || tag.endsWith('/>')) continue;
        if (tag.startsWith('</')) assert.equal(stack.pop(), name, 'Invalid nesting: ' + tag);
        else stack.push(name);
    }
    assert.deepEqual(stack, []);
    const ids = nodes.map(node => node.attrs.id).filter(Boolean);
    assert.equal(new Set(ids).size, ids.length);
    assert.equal(nodes.filter(node => /^<h1\b/.test(node.tag)).length, 1);
});

test('all local links, assets, and anchor destinations exist', () => {
    const ids = new Set(nodes.map(node => node.attrs.id));
    for (const { attrs } of nodes) {
        for (const url of [attrs.href, attrs.src].filter(Boolean)) {
            if (url.startsWith('#')) assert.ok(ids.has(url.slice(1)), url);
            else if (!/^(https?:|mailto:)/.test(url)) assert.ok(fs.existsSync(path.join(root, decodeURIComponent(url.split('?')[0]))), url);
        }
    }
});

test('translations are paired and accessibility translations have both languages', () => {
    const translated = nodes.filter(node => node.attrs['data-pt'] || node.attrs['data-en']);
    assert.ok(translated.length > 0);
    for (const { attrs } of translated) assert.ok(attrs['data-pt'] && attrs['data-en']);
    for (const { attrs } of nodes) {
        if (attrs['data-alt-pt']) assert.ok(attrs['data-alt-en']);
        if (attrs['data-aria-pt']) assert.ok(attrs['data-aria-en']);
    }
});

test('external tabs are isolated and all images have alternatives and dimensions', () => {
    for (const { tag, attrs } of nodes) {
        if (attrs.target === '_blank') assert.match(attrs.rel, /noopener/);
        if (tag.startsWith('<img')) {
            assert.ok(Object.hasOwn(attrs, 'alt'));
            assert.ok(Number(attrs.width) > 0 && Number(attrs.height) > 0);
        }
    }
});

test('progressive enhancement keeps content visible without JavaScript', () => {
    assert.doesNotMatch(css, /opacity:\s*0(?:[;\s}]|$)/);
    assert.match(css, /\[hidden\]\s*\{\s*display:\s*none !important/);
    assert.match(html, /id="year">2026</);
    assert.doesNotMatch(html, /250\+|20 anos|Impacto real/);
});

test('section order and preserved public destinations', () => {
    const sections = nodes.filter(node => node.tag.startsWith('<section')).map(node => node.attrs.id);
    assert.deepEqual(sections, ['inicio', 'trajetoria', 'quem', 'experiencia', 'certificacoes', 'curso', 'projetos', 'contato']);
    const original = ['aws-certified-solutions-architect-associate-brasil', 'aws-certified-ai-practitioner-brasil', 'aws-certified-cloud-practitioner-brasil', 'aws-streaming-fraud-detection', 'data-engineering-netflix', 'referralCode=E28670B9116BA68E08A9', 'credly.com/users/thiago-cardoso-davi', 'analyticsthiagocardoso', 'analyticsdev.thiago@gmail.com'];
    for (const destination of original) assert.ok(html.includes(destination), destination);
});

test('SEO has absolute canonical and correctly typed social image', () => {
    assert.match(html, /rel="canonical" href="https:\/\/thiago-code-lab.github.io\/"/);
    assert.match(html, /property="og:image" content="https:\/\/thiago-code-lab.github.io\/compartilhar.jpg"/);
    const person = JSON.parse(html.match(/id="person-data">([\s\S]*?)<\/script>/)[1]);
    assert.equal(person.jobTitle, 'Cloud & Data Engineer');
    const image = fs.readFileSync(path.join(root, 'compartilhar.jpg'));
    assert.equal(image.subarray(0, 2).toString('hex'), 'ffd8');
    assert.match(html, /property="og:image:type" content="image\/jpeg"/);
});

test('public copy says what is synthetic, academic and dated', () => {
    assert.match(html, /transações sintéticas/);
    assert.match(html, /Projeto acadêmico em equipe/);
    assert.match(html, /An academic team project/);
    assert.match(html, /data-metrics-date>GitHub, 29\/12\/2026/);
});

test('project art exists for both screens and both languages', () => {
    const arts = [...html.matchAll(/data-arte="(\w+)"( data-traduz)?/g)];
    assert.equal(arts.length, 8);
    for (const [, name, translated] of arts) {
        for (const suffix of ['', '-celular', ...(translated ? ['-en', '-en-celular'] : [])]) {
            assert.ok(fs.existsSync(path.join(root, 'assets/artes', name + suffix + '.svg')), name + suffix);
        }
    }
});

test('opening scene has one dot per day, stacked by stage without overlap', () => {
    const stages = nodes.filter(node => node.attrs['data-inicio']).map(({ attrs }) => dias(attrs['data-inicio'], attrs['data-fim'], new Date(2026, 11, 29)));
    assert.deepEqual(stages, [580, 942, 184, 150, 212]);
    const boxes = stages.map((_, i) => ({ left: i * 72, width: 62, height: 420, bottom: 700 }));
    const { destinos, raio } = empilhar(boxes, stages);
    assert.equal(destinos.length, 2068);
    assert.equal(new Set(destinos.map(String)).size, destinos.length);
    assert.ok(raio > 1 && destinos.every(([, y]) => y >= 280 && y <= 700));
    assert.equal(fs.statSync(path.join(root, 'assets/retrato.bin')).size, 2068 * 6);
});

test('no link leads to the public folder that held personal documents', () => {
    assert.doesNotMatch(html, /drive\.google\.com/);
});

test('static numbers match the metrics snapshot', () => {
    const values = { ...SNAPSHOT.repos, total: totals(SNAPSHOT.repos) };
    const shown = [...html.matchAll(/data-metric="(\w+)-(\w+)">([\d.]+)</g)];
    assert.equal(shown.length, 5);
    for (const [, key, type, text] of shown) assert.equal(Number(text.replace('.', '')), values[key][type]);
});
