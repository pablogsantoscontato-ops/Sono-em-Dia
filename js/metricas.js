/* Cartões de métricas da página Estatísticas que a pessoa pode ocultar ou exibir. */
export const METRICAS = [
  { id: 'media', rotulo: 'Média diária' },
  { id: 'total', rotulo: 'Total no período' },
  { id: 'melhor', rotulo: 'Melhor noite' },
  { id: 'curta', rotulo: 'Noite mais curta' },
  { id: 'meta', rotulo: 'Meta atingida' },
  { id: 'regularidade', rotulo: 'Regularidade' },
  { id: 'cochilos', rotulo: 'Cochilos' },
  { id: 'evolucao', rotulo: 'Evolução' },
];
export const CHAVE_AJUSTE_METRICAS = 'metricas_ocultas'; // chave na tabela ajustes (segue a conta)
const IDS = new Set(METRICAS.map((m) => m.id));

/** Lista de ocultas vinda do banco ou de outro lugar: só ids conhecidos, sem repetir, na ordem dos cartões. */
export function normalizarOcultas(v) {
  if (!Array.isArray(v)) return [];
  const s = new Set(v.filter((id) => typeof id === 'string' && IDS.has(id)));
  return METRICAS.map((m) => m.id).filter((id) => s.has(id));
}
/** Oculta a métrica se estiver visível, ou exibe se estiver oculta. */
export function alternarMetrica(ocultas, id) {
  if (!IDS.has(id)) return normalizarOcultas(ocultas);
  const atual = normalizarOcultas(ocultas);
  return normalizarOcultas(atual.includes(id) ? atual.filter((x) => x !== id) : [...atual, id]);
}
export const metricasVisiveis = (ocultas) => { const o = new Set(normalizarOcultas(ocultas)); return METRICAS.filter((m) => !o.has(m.id)); };
