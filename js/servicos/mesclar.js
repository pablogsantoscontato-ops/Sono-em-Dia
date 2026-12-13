/* ==========================================================
   Junta a cópia deste aparelho com o que mudou na conta (modelo do Proficiency Study).
   Funções puras, sem rede nem navegador: testadas em tests/unit/mesclar.test.js.
   ========================================================== */

/** Releitura para trás, para nada escapar entre duas leituras (relógios e transações longas). */
export const SOBREPOR_MS = 2 * 60000;
/** Noites apagadas somem de vez do servidor depois de 30 dias (pg_cron).
 *  Cópia mais velha que isso pode ter perdido exclusões: lê a conta inteira de novo. */
export const CURSOR_MAX_DIAS = 25;

/** De onde a próxima leitura incremental começa (null = ler tudo). */
export function inicioLeitura(cursor, agora = Date.now()) {
  const t = Date.parse(cursor || '');
  if (!Number.isFinite(t)) return null;
  if (agora - t > CURSOR_MAX_DIAS * 864e5) return null;
  return new Date(t - SOBREPOR_MS).toISOString();
}

/**
 * Aplica as mudanças lidas (com `apagado`) sobre a lista atual.
 * Devolve a lista nova, o que gravar/tirar da cópia local e o cursor novo.
 * Uma linha mais velha que a que já temos (mesmo id) é ignorada.
 */
export function mesclarMudancas(atual, mudancas, cursorAnterior = null) {
  const porId = new Map(atual.map((r) => [r.id, r]));
  const por = [], tirar = [];
  let cursor = cursorAnterior;
  for (const m of mudancas) {
    if (m.atualizadoEm && (!cursor || m.atualizadoEm > cursor)) cursor = m.atualizadoEm;
    const ex = porId.get(m.id);
    if (ex && ex.atualizadoEm && m.atualizadoEm && ex.atualizadoEm > m.atualizadoEm) continue;
    if (m.apagado) {
      if (porId.delete(m.id)) tirar.push(m.id);
      continue;
    }
    const { apagado, ...r } = m;
    porId.set(r.id, r);
    por.push(r);
  }
  return { lista: [...porId.values()], por, tirar, cursor };
}
