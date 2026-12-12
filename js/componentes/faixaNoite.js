/* Faixa da noite: a assinatura visual do Sono em Dia.
   Uma linha do tempo das 18h às 14h do dia seguinte, com o trecho em que a pessoa dormiu
   e, por trás, a janela da meta (deitar → acordar). Leve: só HTML e CSS. */
const INICIO = 18 * 60, FIM = 38 * 60; // 18:00 → 14:00 (+1 dia)
const VAO = FIM - INICIO;

function minutos(hhmm) {
  const [h, m] = String(hhmm).split(':').map(Number);
  return h * 60 + m;
}
/** Converte um par deitar/acordar em posições (%) na faixa. */
export function posicoes(dormir, acordar) {
  let d = minutos(dormir); if (d < 12 * 60) d += 1440;
  let a = minutos(acordar); while (a <= d) a += 1440;
  const p = (x) => Math.max(0, Math.min(100, ((x - INICIO) / VAO) * 100));
  return { ini: p(d), fim: p(a) };
}

const MARCAS = [['20h', 20], ['0h', 24], ['4h', 28], ['8h', 32], ['12h', 36]];

export function faixaNoiteHTML({ dormir, acordar, metaDormir, metaAcordar, compacta = false, rotulo = '' }) {
  const meta = metaDormir && metaAcordar ? posicoes(metaDormir, metaAcordar) : null;
  const s = dormir && acordar ? posicoes(dormir, acordar) : null;
  const aria = rotulo || (s ? `Dormiu das ${dormir} às ${acordar}` : 'Sem registro');
  return `<div class="faixa${compacta ? ' faixa-compacta' : ''}" role="img" aria-label="${aria}">
    <div class="faixa-trilho">
      ${meta ? `<span class="faixa-meta" style="left:${meta.ini}%;width:${meta.fim - meta.ini}%"></span>` : ''}
      ${s ? `<span class="faixa-sono" style="left:${s.ini}%;width:${Math.max(1.5, s.fim - s.ini)}%"></span>` : ''}
    </div>
    ${compacta ? '' : `<div class="faixa-marcas" aria-hidden="true">${MARCAS.map(([t, h]) => `<span style="left:${((h * 60 - INICIO) / VAO) * 100}%">${t}</span>`).join('')}</div>`}
  </div>`;
}
