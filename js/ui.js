/* ==========================================================
   Utilitários de interface: avisos, diálogos, animações leves.
   ========================================================== */
import { icone } from './icones.js';
import { prefs } from './armazenamento.js';

export const $ = (sel, raiz = document) => raiz.querySelector(sel);
export const $$ = (sel, raiz = document) => [...raiz.querySelectorAll(sel)];

export function esc(txt) {
  return String(txt ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function debounce(fn, ms = 200) {
  let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

/** true quando o usuário pediu menos movimento (sistema ou Configurações). */
export function movimentoReduzido() {
  const p = prefs().animacoes;
  if (p === 'desligadas' || p === 'reduzidas') return true;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
export const animacoesDesligadas = () => prefs().animacoes === 'desligadas';

export function aplicarPreferenciasVisuais() {
  const p = prefs();
  const html = document.documentElement;
  let tema = p.tema;
  if (tema === 'sistema') tema = window.matchMedia('(prefers-color-scheme: light)').matches ? 'claro' : 'escuro';
  html.dataset.tema = tema;
  html.classList.toggle('menos-mov', movimentoReduzido());
  html.classList.toggle('sem-anim', p.animacoes === 'desligadas');
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = tema === 'claro' ? '#F6F6F3' : '#0E1117';
}

/* ---------- Avisos (toast) ---------- */
export function aviso(texto, tipo = 'ok', ms = 3200) {
  const area = $('#avisos');
  const el = document.createElement('div');
  el.className = `aviso aviso-${tipo}`;
  el.setAttribute('role', 'status');
  const ic = tipo === 'erro' ? 'alerta' : tipo === 'info' ? 'sobre' : tipo === 'festa' ? 'estrela' : 'check';
  el.innerHTML = `<span class="aviso-ic">${icone(ic)}</span><span class="aviso-txt"></span>`;
  el.querySelector('.aviso-txt').textContent = texto;
  area.appendChild(el);
  requestAnimationFrame(() => el.classList.add('vis'));
  setTimeout(() => { el.classList.remove('vis'); setTimeout(() => el.remove(), 400); }, ms);
}

/* ---------- Diálogo de confirmação acessível ---------- */
export function confirmar({ titulo, texto, ok = 'Confirmar', cancelar = 'Cancelar', perigo = false }) {
  return new Promise((resolve) => {
    const fundo = document.createElement('div');
    fundo.className = 'modal-fundo';
    fundo.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-labelledby="mdt">
      <h3 id="mdt"></h3><p class="modal-txt"></p>
      <div class="modal-acoes"><button class="btn btn-fantasma" data-r="0"></button><button class="btn ${perigo ? 'btn-perigo' : 'btn-primario'}" data-r="1"></button></div></div>`;
    fundo.querySelector('h3').textContent = titulo;
    fundo.querySelector('.modal-txt').textContent = texto;
    fundo.querySelector('[data-r="0"]').textContent = cancelar;
    fundo.querySelector('[data-r="1"]').textContent = ok;
    const anterior = document.activeElement;
    const fechar = (v) => {
      fundo.classList.remove('vis');
      document.removeEventListener('keydown', tecla, true);
      setTimeout(() => fundo.remove(), 250);
      if (anterior && anterior.focus) anterior.focus();
      resolve(v);
    };
    const tecla = (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); fechar(false); }
      if (e.key === 'Tab') {
        const bts = $$('button', fundo); const i = bts.indexOf(document.activeElement);
        e.preventDefault(); bts[(i + (e.shiftKey ? -1 : 1) + bts.length) % bts.length].focus();
      }
    };
    fundo.addEventListener('click', (e) => { if (e.target === fundo) fechar(false); const b = e.target.closest('[data-r]'); if (b) fechar(b.dataset.r === '1'); });
    document.addEventListener('keydown', tecla, true);
    document.body.appendChild(fundo);
    requestAnimationFrame(() => { fundo.classList.add('vis'); fundo.querySelector('[data-r="1"]').focus(); });
  });
}

/* ---------- Efeito de ondulação ---------- */
export function instalarOndulacao() {
  document.addEventListener('pointerdown', (e) => {
    const alvo = e.target.closest('.btn, .card-clicavel, .chip, .nav-item, .bn-item');
    if (!alvo || animacoesDesligadas()) return;
    const r = alvo.getBoundingClientRect();
    const o = document.createElement('span');
    o.className = 'onda';
    const t = Math.max(r.width, r.height) * 2;
    o.style.cssText = `width:${t}px;height:${t}px;left:${e.clientX - r.left - t / 2}px;top:${e.clientY - r.top - t / 2}px`;
    alvo.appendChild(o);
    setTimeout(() => o.remove(), 600);
  }, { passive: true });
}

/* ---------- Números que contam até o valor ---------- */
export function contar(el, ate, { dur = 900, formatar = (v) => Math.round(v) } = {}) {
  if (ate === null || ate === undefined || Number.isNaN(ate)) return;
  if (movimentoReduzido()) { el.textContent = formatar(ate); return; }
  const ini = performance.now();
  const passo = (t) => {
    const p = Math.min(1, (t - ini) / dur);
    const e = 1 - Math.pow(1 - p, 3);
    el.textContent = formatar(ate * e);
    if (p < 1) requestAnimationFrame(passo);
  };
  requestAnimationFrame(passo);
}

/* ---------- Anel de progresso SVG ---------- */
export function anel({ pct = 0, tam = 120, esp = 10, cls = '', conteudo = '' }) {
  const r = (tam - esp) / 2, c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(100, pct ?? 0));
  return `<div class="anel ${cls}" style="width:${tam}px;height:${tam}px">
    <svg viewBox="0 0 ${tam} ${tam}" width="${tam}" height="${tam}" aria-hidden="true">
      <defs><linearGradient id="ga${tam}${cls.replace(/\W/g, '')}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="var(--roxo-2)"/><stop offset="1" stop-color="var(--azul)"/></linearGradient></defs>
      <circle cx="${tam / 2}" cy="${tam / 2}" r="${r}" class="anel-trilho" stroke-width="${esp}" fill="none"/>
      <circle cx="${tam / 2}" cy="${tam / 2}" r="${r}" class="anel-valor" stroke="url(#ga${tam}${cls.replace(/\W/g, '')})" stroke-width="${esp}" fill="none"
        stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c}" data-alvo="${c * (1 - p / 100)}" transform="rotate(-90 ${tam / 2} ${tam / 2})"/>
    </svg><div class="anel-centro">${conteudo}</div></div>`;
}
/** Preenche suavemente anéis e barras dentro de um elemento. */
export function animarProgresso(raiz) {
  requestAnimationFrame(() => requestAnimationFrame(() => {
    $$('.anel-valor', raiz).forEach((c) => { c.style.strokeDashoffset = c.dataset.alvo; });
    $$('.barra-valor', raiz).forEach((b) => { b.style.width = b.dataset.alvo + '%'; });
  }));
}

/* ---------- Mini gráfico (sparkline) em SVG puro, bem leve ---------- */
export function sparkline(valores, { larg = 96, alt = 28, cor = 'var(--roxo-2)' } = {}) {
  const v = valores.filter((x) => x !== null && x !== undefined);
  if (v.length < 2) return '<span class="spark-vazio">—</span>';
  const min = Math.min(...v), max = Math.max(...v), amp = max - min || 1;
  const pts = [];
  valores.forEach((x, i) => {
    if (x === null || x === undefined) return;
    pts.push([(i / (valores.length - 1)) * larg, alt - 3 - ((x - min) / amp) * (alt - 6)]);
  });
  const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
  const area = `${d} L${pts[pts.length - 1][0].toFixed(1)} ${alt} L${pts[0][0].toFixed(1)} ${alt} Z`;
  return `<svg class="spark" viewBox="0 0 ${larg} ${alt}" width="${larg}" height="${alt}" aria-hidden="true" preserveAspectRatio="none">
    <path d="${area}" fill="${cor}" opacity=".14"/><path d="${d}" fill="none" stroke="${cor}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}

/* ---------- Pequena celebração com estrelas ---------- */
export function celebrar(mensagem) {
  if (mensagem) aviso(mensagem, 'festa', 4200);
  if (movimentoReduzido()) return;
  const area = document.createElement('div');
  area.className = 'festa';
  for (let i = 0; i < 18; i++) {
    const s = document.createElement('span');
    s.className = 'festa-estrela';
    s.style.left = 30 + Math.random() * 40 + '%';
    s.style.setProperty('--dx', (Math.random() * 240 - 120).toFixed(0) + 'px');
    s.style.setProperty('--dy', (-120 - Math.random() * 180).toFixed(0) + 'px');
    s.style.animationDelay = (Math.random() * 0.25).toFixed(2) + 's';
    s.innerHTML = icone('estrela');
    area.appendChild(s);
  }
  document.body.appendChild(area);
  setTimeout(() => area.remove(), 1800);
}

/** Entrada escalonada: aplica atraso progressivo aos elementos .entra */
export function escalonar(raiz) {
  $$('.entra', raiz).forEach((el, i) => { el.style.animationDelay = Math.min(i * 55, 600) + 'ms'; });
}

export function vazio({ icone: ic = 'lua', titulo, texto, acao = '' }) {
  return `<div class="vazio">${icone(ic, 'vazio-ic')}<h3>${esc(titulo)}</h3><p>${esc(texto)}</p>${acao}</div>`;
}

export function botaoAjuda(topico) {
  return `<a class="btn-ajuda" href="#ajuda?topico=${topico}" aria-label="Ajuda sobre esta página" title="Ajuda sobre esta página">?</a>`;
}

/** Normalização de texto compartilhada (chat e buscas). */
export function normalizar(txt) {
  return String(txt || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9:/\s]/g, ' ').replace(/\s+/g, ' ').trim();
}
