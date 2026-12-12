/* ==========================================================
   Cópia local da conta no IndexedDB (modelo do Proficiency Study).
   Por quê: abrir o site não precisa baixar 30 anos de noites toda vez. A cópia guarda
   as noites já recebidas e o "cursor" (hora da última mudança lida); a conta só envia
   o que mudou depois disso. Um banco por conta; sair da conta apaga a cópia.
   Sem IndexedDB (navegador antigo ou modo privado restrito), tudo segue funcionando:
   o site só lê a conta inteira a cada visita, como antes.
   ========================================================== */
const VERSAO = 1;
const REG = 'registros', META = 'meta';
const nomeBanco = (userId) => `sono-em-dia:${userId}`;

let db = null, dono = null;

/** Abre a cópia desta conta. Resolve true se deu certo. */
export function abrir(userId) {
  if (db && dono === userId) return Promise.resolve(true);
  fechar();
  if (typeof indexedDB === 'undefined') return Promise.resolve(false);
  return new Promise((ok) => {
    let r;
    try { r = indexedDB.open(nomeBanco(userId), VERSAO); } catch { ok(false); return; }
    const t = setTimeout(() => ok(false), 8000); // navegador travado: segue sem a cópia
    r.onupgradeneeded = () => {
      const b = r.result;
      if (!b.objectStoreNames.contains(REG)) b.createObjectStore(REG, { keyPath: 'id' });
      if (!b.objectStoreNames.contains(META)) b.createObjectStore(META);
    };
    r.onsuccess = () => {
      clearTimeout(t);
      db = r.result; dono = userId;
      db.onversionchange = () => fechar();
      ok(true);
    };
    r.onerror = r.onblocked = () => { clearTimeout(t); ok(false); };
  });
}
export const aberto = () => !!db;
export function fechar() { try { db?.close(); } catch { /* ignora */ } db = null; dono = null; }

function transacao(lojas, modo, fn) {
  return new Promise((ok, erro) => {
    if (!db) { erro(new Error('Cópia local fechada')); return; }
    let t, res;
    try { t = db.transaction(lojas, modo); res = fn(t); } catch (e) { erro(e); return; }
    t.oncomplete = () => ok(res && typeof res === 'object' && 'result' in res ? res.result : res);
    t.onerror = () => erro(t.error);
    t.onabort = () => erro(t.error || new Error('Gravação cancelada'));
  });
}

/** Lê tudo: { registros, cursor }. */
export async function ler() {
  const [registros, cursor] = await Promise.all([
    transacao(REG, 'readonly', (t) => t.objectStore(REG).getAll()),
    transacao(META, 'readonly', (t) => t.objectStore(META).get('cursor')),
  ]);
  return { registros: Array.isArray(registros) ? registros : [], cursor: typeof cursor === 'string' ? cursor : null };
}

/** Grava numa só transação (ou tudo entra, ou nada). */
export function gravar({ por = [], tirar = [], cursor, limpar = false }) {
  return transacao([REG, META], 'readwrite', (t) => {
    const s = t.objectStore(REG), m = t.objectStore(META);
    if (limpar) { s.clear(); m.clear(); }
    tirar.forEach((id) => s.delete(id));
    por.forEach((r) => s.put(r));
    if (cursor) m.put(cursor, 'cursor');
  });
}

/** Apaga a cópia desta conta (ao sair ou excluir a conta). */
export function apagar(userId) {
  if (dono === userId) fechar();
  if (typeof indexedDB === 'undefined') return Promise.resolve();
  return new Promise((ok) => {
    try {
      const r = indexedDB.deleteDatabase(nomeBanco(userId));
      r.onsuccess = r.onerror = r.onblocked = () => ok();
    } catch { ok(); }
  });
}
