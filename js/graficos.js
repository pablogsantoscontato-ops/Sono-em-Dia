/* ==========================================================
   Camada de gráficos (Chart.js local em vendor/).
   - Cria cada gráfico só quando aparece na tela (sob demanda).
   - Reaproveita o gráfico ao trocar filtros (update em vez de recriar).
   - Destrói tudo ao sair da página.
   - Plano B: tabela/resumo em texto se algo falhar.
   ========================================================== */
import { movimentoReduzido, esc } from './ui.js';

const ativos = new Set();
const observadores = new Set();

export function cores() {
  const s = getComputedStyle(document.documentElement);
  const v = (n) => s.getPropertyValue(n).trim();
  return {
    texto: v('--texto-2'), grade: v('--grade'), roxo: v('--roxo'), roxo2: v('--roxo-2'), azul: v('--azul'),
    verde: v('--verde'), amarelo: v('--amarelo'), vermelho: v('--vermelho'), ciano: v('--ciano'),
    card: v('--card-solido'), texto1: v('--texto'),
  };
}

const ehCelular = () => window.matchMedia('(max-width: 767px)').matches;

function opcoesBase(qtdPontos) {
  const c = cores();
  const animar = !movimentoReduzido() && qtdPontos < 400;
  return {
    responsive: true, maintainAspectRatio: false,
    devicePixelRatio: Math.min(window.devicePixelRatio || 1, ehCelular() ? 1.5 : 2),
    animation: animar ? { duration: 500, easing: 'easeOutCubic' } : false,
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: { labels: { color: c.texto, boxWidth: 10, boxHeight: 10, usePointStyle: true, font: { size: 12 } } },
      tooltip: {
        backgroundColor: c.card, titleColor: c.texto1, bodyColor: c.texto1, borderColor: c.grade, borderWidth: 1,
        padding: 10, cornerRadius: 10, displayColors: true, boxPadding: 4,
      },
    },
    scales: {
      x: { ticks: { color: c.texto, maxRotation: 0, autoSkip: true, autoSkipPadding: 10, font: { size: 11 } }, grid: { display: false }, border: { color: c.grade } },
      y: { ticks: { color: c.texto, font: { size: 11 } }, grid: { color: c.grade }, border: { display: false } },
    },
  };
}

/** Mescla superficial de opções. */
function mesclar(a, b) {
  const out = { ...a };
  for (const k in b) out[k] = b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] ? mesclar(a[k], b[k]) : b[k];
  return out;
}

function planoB(caixa, fb) {
  if (!fb) { caixa.innerHTML = '<p class="grafico-erro">Não foi possível desenhar o gráfico.</p>'; return; }
  const linhas = fb.linhas.slice(-40).map((l) => `<tr>${l.map((x) => `<td>${esc(x)}</td>`).join('')}</tr>`).join('');
  caixa.innerHTML = `<div class="tabela-fb"><p class="mini">Resumo em tabela (o gráfico não pôde ser exibido).</p><table><thead><tr>${fb.colunas.map((x) => `<th>${esc(x)}</th>`).join('')}</tr></thead><tbody>${linhas}</tbody></table></div>`;
}

/**
 * Gráfico sob demanda.
 * @param {HTMLElement} caixa elemento .grafico-caixa (recebe o canvas)
 * @param {() => {tipo, dados, opcoes, pontos, fallback}} gerar
 */
export function graficoSobDemanda(caixa, gerar) {
  let chart = null;
  let pendente = gerar;
  const ctrl = {
    get chart() { return chart; },
    atualizar(novoGerar) {
      pendente = novoGerar;
      if (!chart) return;
      try {
        const cfg = novoGerar();
        if (cfg.vazio) { ctrl.destruir(); caixa.innerHTML = cfg.vazio; return; }
        chart.data.labels = cfg.dados.labels;
        chart.data.datasets.forEach((ds, i) => { if (cfg.dados.datasets[i]) Object.assign(ds, cfg.dados.datasets[i]); });
        if (chart.data.datasets.length !== cfg.dados.datasets.length) chart.data.datasets = cfg.dados.datasets;
        chart.options = mesclar(opcoesBase(cfg.pontos || 0), cfg.opcoes || {});
        chart.update();
      } catch (e) { console.error(e); planoB(caixa, novoGerar().fallback); }
    },
    destruir() { if (chart) { chart.destroy(); ativos.delete(chart); chart = null; } },
  };
  const desenhar = () => {
    const cfg = pendente();
    if (cfg.vazio) { caixa.innerHTML = cfg.vazio; caixa.classList.remove('esqueleto'); return; }
    try {
      if (typeof window.Chart === 'undefined') throw new Error('Chart.js indisponível');
      caixa.innerHTML = '<canvas></canvas>';
      chart = new window.Chart(caixa.querySelector('canvas'), {
        type: cfg.tipo, data: cfg.dados, options: mesclar(opcoesBase(cfg.pontos || 0), cfg.opcoes || {}),
      });
      ativos.add(chart);
    } catch (e) { console.error(e); planoB(caixa, cfg.fallback); }
    caixa.classList.remove('esqueleto');
  };
  caixa.classList.add('esqueleto');
  if ('IntersectionObserver' in window) {
    const obs = new IntersectionObserver((ents) => {
      if (ents.some((e) => e.isIntersecting)) { obs.disconnect(); observadores.delete(obs); requestAnimationFrame(() => (chart ? ctrl.atualizar(pendente) : (caixa.isConnected && desenhar()))); }
    }, { rootMargin: '80px' });
    obs.observe(caixa); observadores.add(obs);
  } else desenhar();
  ctrlsAtivos.add(ctrl);
  return ctrl;
}
const ctrlsAtivos = new Set();

/** Chamado pelo roteador ao sair de uma página. */
export function destruirTodos() {
  observadores.forEach((o) => o.disconnect()); observadores.clear();
  ctrlsAtivos.forEach((c) => c.destruir()); ctrlsAtivos.clear();
  ativos.forEach((c) => c.destroy()); ativos.clear();
}

/** Gradiente vertical para áreas (estilo das referências). */
export function gradienteArea(cor, alpha1 = 0.35) {
  return (ctx) => {
    const { chart } = ctx; const { ctx: g, chartArea } = chart;
    if (!chartArea) return cor;
    const grad = g.createLinearGradient(0, chartArea.top, 0, chartArea.bottom);
    grad.addColorStop(0, hexAlpha(cor, alpha1)); grad.addColorStop(1, hexAlpha(cor, 0));
    return grad;
  };
}
export function hexAlpha(hex, a) {
  const h = hex.replace('#', '').trim();
  if (h.length !== 6) return hex;
  const n = parseInt(h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
export function corClasse(classe) {
  const c = cores();
  return { 'muito-abaixo': c.vermelho, abaixo: c.amarelo, dentro: c.verde, acima: c.azul, sem: c.grade }[classe];
}

export function htmlVazio(texto = 'Sem registros neste período.') {
  return `<div class="grafico-vazio"><svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M3 3v18h18"/><path d="M7 15l4-4 3 3 5-6"/></svg><p>${esc(texto)}</p></div>`;
}
