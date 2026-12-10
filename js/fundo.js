/* Fundo sutil de estrelas: movimento muito leve, pausa com a aba oculta
   e respeita as opções de reduzir/desativar animações. */
import { movimentoReduzido, debounce } from './ui.js';
import { aoMudar } from './armazenamento.js';

export function iniciarFundo(canvas) {
  const ctx = canvas.getContext('2d');
  let estrelas = [], larg = 0, alt = 0, raf = 0, ultimo = 0;
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);

  function medir() {
    larg = window.innerWidth; alt = window.innerHeight;
    canvas.width = Math.round(larg * dpr); canvas.height = Math.round(alt * dpr);
    canvas.style.width = larg + 'px'; canvas.style.height = alt + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const qtd = Math.round(Math.min(90, (larg * alt) / 16000));
    estrelas = Array.from({ length: qtd }, () => ({
      x: Math.random() * larg, y: Math.random() * alt, r: Math.random() * 1.2 + 0.3,
      f: Math.random() * Math.PI * 2, v: Math.random() * 0.6 + 0.2, dx: (Math.random() - 0.5) * 0.04,
    }));
    desenhar(0);
  }

  function desenhar(t) {
    ctx.clearRect(0, 0, larg, alt);
    const claro = document.documentElement.dataset.tema === 'claro';
    const base = claro ? '99,102,241' : '226,232,255';
    for (const s of estrelas) {
      const a = (claro ? 0.18 : 0.55) * (0.55 + 0.45 * Math.sin(s.f + t * 0.0006 * s.v));
      ctx.fillStyle = `rgba(${base},${a.toFixed(3)})`;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill();
    }
  }

  function quadro(t) {
    raf = requestAnimationFrame(quadro);
    if (t - ultimo < 50) return; // ~20 fps: leve para a bateria
    const dt = t - ultimo; ultimo = t;
    for (const s of estrelas) { s.x += s.dx * dt * 0.05; if (s.x < 0) s.x = larg; if (s.x > larg) s.x = 0; }
    desenhar(t);
  }

  function controlar() {
    cancelAnimationFrame(raf); raf = 0;
    if (document.hidden) return;
    if (movimentoReduzido()) { desenhar(0); return; }
    raf = requestAnimationFrame(quadro);
  }

  medir();
  controlar();
  window.addEventListener('resize', debounce(medir, 200));
  document.addEventListener('visibilitychange', controlar);
  aoMudar((tipo) => { if (tipo === 'prefs' || tipo === 'tudo') { controlar(); desenhar(0); } });
}
