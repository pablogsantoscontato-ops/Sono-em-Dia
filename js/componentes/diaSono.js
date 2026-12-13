/* Registros de um dia (noite + cochilos) em pílulas: "Noite 23:00–07:00 · 7h45", "Cochilo 14:00–14:30 · 30min". */
import * as D from '../datas.js';
import * as C from '../calculos.js';

export function cochilosHTML(d) {
  if (!d || !d.itens) return '';
  return `<ul class="cochilos-dia" aria-label="Registros do dia">${d.itens.map((r) => `<li>${C.rotuloTipo(r)} ${r.horaDormir}–${r.horaAcordar} · <b>${D.fmtDur(C.efetivo(r), true)}</b></li>`).join('')}</ul>`;
}
