/* ==========================================================
   Fila de sincronização com o Supabase.
   - Toda alteração entra na fila e é enviada em segundo plano (em lotes).
   - Sem internet, a fila fica guardada neste aparelho e é enviada quando a conexão volta,
     então nada se perde se a pessoa fechar a aba.
   - Alterações repetidas no mesmo item são juntadas (só a última vai para o servidor).
   ========================================================== */
import * as B from './banco.js';

const ESPERA = [1500, 4000, 10000, 30000, 60000];
let userId = null;
let fila = new Map();          // chave → operação (ordem de inserção preservada)
let rodando = false, timer = 0, tentativa = 0;
let aoRejeitar = () => {};
const ouvintes = new Set();
const estado = { fase: 'ok', pendentes: 0, ultimaSync: null, mensagem: '' };

const chaveLocal = () => `sonoemdia:fila:${userId}`;
function persistir() {
  if (!userId) return;
  try {
    if (fila.size) localStorage.setItem(chaveLocal(), JSON.stringify([...fila.values()]));
    else localStorage.removeItem(chaveLocal());
  } catch { /* armazenamento cheio: a fila continua na memória */ }
}
function avisar(parcial) {
  Object.assign(estado, parcial, { pendentes: fila.size });
  ouvintes.forEach((fn) => { try { fn({ ...estado }); } catch (e) { console.error(e); } });
}
export const estadoSync = () => ({ ...estado, pendentes: fila.size });
export function aoMudarSync(fn) { ouvintes.add(fn); fn(estadoSync()); return () => ouvintes.delete(fn); }
export const temPendencias = () => fila.size > 0 || rodando;

/** Liga a fila à conta atual e devolve as operações que ficaram pendentes de uma visita anterior. */
export function iniciarSync(id, { rejeitado } = {}) {
  userId = id; aoRejeitar = rejeitado || aoRejeitar;
  fila = new Map();
  try {
    const salvas = JSON.parse(localStorage.getItem(chaveLocal()) || '[]');
    if (Array.isArray(salvas)) salvas.forEach((op) => op && op.chave && fila.set(op.chave, op));
  } catch { /* fila corrompida: ignora */ }
  window.addEventListener('online', () => { tentativa = 0; agendar(0); });
  window.addEventListener('offline', () => avisar({ fase: 'offline', mensagem: '' }));
  if (fila.size) agendar(0);
  avisar({ fase: fila.size ? (navigator.onLine ? 'salvando' : 'offline') : 'ok' });
  return [...fila.values()];
}

function enfileirar(op) {
  fila.delete(op.chave); fila.set(op.chave, op);
  persistir();
  avisar({ fase: navigator.onLine ? 'salvando' : 'offline' });
  agendar(250);
}

export const salvarRegistroRemoto = (r) => enfileirar({ chave: 'reg:' + r.id, tipo: 'upsert', registro: r });
export const excluirRegistroRemoto = (id) => enfileirar({ chave: 'reg:' + id, tipo: 'delete', id });
export function salvarPerfilRemoto(parcial) {
  const atual = fila.get('perfil');
  const dados = { ...(atual ? atual.dados : {}), ...parcial };
  fila.delete('perfil');
  enfileirar({ chave: 'perfil', tipo: 'perfil', dados });
}
export const salvarConversaRemota = (mensagens) => enfileirar({ chave: 'conversa', tipo: 'conversa', mensagens });
/** Preferência da tabela ajustes (chave → valor). */
export const salvarAjusteRemoto = (chave, valor) => enfileirar({ chave: 'aj:' + chave, tipo: 'ajuste', nome: chave, valor });
export function limparRegistrosRemoto() {
  for (const k of [...fila.keys()]) if (k.startsWith('reg:') || k === 'limpar') fila.delete(k);
  enfileirar({ chave: 'limpar', tipo: 'limpar' });
}

function agendar(ms) {
  clearTimeout(timer);
  timer = setTimeout(executar, ms);
}

/** Envia a fila. Agrupa registros consecutivos num único lote (exclusões antes das gravações). */
async function executar() {
  if (rodando || !userId || !fila.size) return;
  if (!navigator.onLine) { avisar({ fase: 'offline' }); return; }
  rodando = true;
  avisar({ fase: 'salvando' });
  const ops = [...fila.values()];
  let i = 0;
  try {
    while (i < ops.length) {
      const op = ops[i];
      if (op.tipo === 'upsert' || op.tipo === 'delete') {
        const lote = [];
        while (i < ops.length && (ops[i].tipo === 'upsert' || ops[i].tipo === 'delete')) lote.push(ops[i++]);
        const del = lote.filter((o) => o.tipo === 'delete').map((o) => o.id);
        const ups = lote.filter((o) => o.tipo === 'upsert').map((o) => o.registro);
        const enviar = async (dl, up) => { if (dl.length) await B.excluirRegistros(dl); if (up.length) await B.gravarRegistros(up, userId); };
        try { await enviar(del, ups); removerDaFila(lote); }
        catch (e) {
          if (e.temporario) throw e;
          // Um item recusado não pode derrubar o lote inteiro: reenvia um por um.
          for (const o of lote) await tentarOuRejeitar([o], () => (o.tipo === 'delete' ? enviar([o.id], []) : enviar([], [o.registro])));
        }
      } else {
        i++;
        await tentarOuRejeitar([op], () => (op.tipo === 'perfil' ? B.gravarPerfil(op.dados, userId)
          : op.tipo === 'conversa' ? B.gravarConversa(op.mensagens, userId)
          : op.tipo === 'ajuste' ? B.gravarAjustes({ [op.nome]: op.valor }, userId)
          : B.excluirTodosRegistros(userId)));
      }
    }
    tentativa = 0;
    avisar({ fase: fila.size ? 'salvando' : 'ok', ultimaSync: new Date(), mensagem: '' });
  } catch (e) {
    // Falha temporária (rede/servidor): mantém a fila e tenta de novo com espera crescente.
    console.warn('[sincronização]', e.message);
    const espera = ESPERA[Math.min(tentativa++, ESPERA.length - 1)];
    avisar({ fase: navigator.onLine ? 'pendente' : 'offline', mensagem: 'Sem resposta do servidor. Nova tentativa em instantes.' });
    rodando = false;
    agendar(espera);
    return;
  }
  rodando = false;
  if (fila.size) agendar(50);
}

async function tentarOuRejeitar(lote, fn) {
  try { await fn(); }
  catch (e) {
    if (e.temporario) throw e;
    // Recusado pelo servidor (validação/permissão): não adianta repetir.
    console.error('[sincronização] recusado', e);
    lote.forEach((o) => { if (fila.get(o.chave) === o) fila.delete(o.chave); });
    persistir();
    aoRejeitar(lote, e);
    return;
  }
  removerDaFila(lote);
}
function removerDaFila(lote) {
  lote.forEach((o) => { if (fila.get(o.chave) === o) fila.delete(o.chave); });
  persistir();
}

/** Espera a fila esvaziar (usado antes de sair da conta). */
export async function esvaziar(limiteMs = 8000) {
  const ini = Date.now();
  agendar(0);
  while ((fila.size || rodando) && Date.now() - ini < limiteMs && navigator.onLine) await new Promise((r) => setTimeout(r, 150));
  return fila.size === 0;
}
/** Descarta a fila local (ao sair da conta neste aparelho, depois de avisar a pessoa). */
export function descartarFila() { fila.clear(); persistir(); avisar({ fase: 'ok' }); }
