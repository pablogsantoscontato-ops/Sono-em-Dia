/* ==========================================================
   Operações de banco (Supabase/PostgreSQL) — todas centralizadas aqui.
   O restante do site não conhece nomes de tabelas nem colunas.
   ========================================================== */
import { supabase } from './supabase.js';

const T_REG = 'registros_sono', T_PERFIL = 'perfis', T_CONVERSA = 'conversas_assistente', T_AJUSTES = 'ajustes';
const COLUNAS_REG = 'id,tipo,data_dormir,hora_dormir,data_acordar,hora_acordar,latencia,despertares,tempo_acordado,sensacao,obs,demo,apagado,criado_em,atualizado_em';
const PAGINA = 1000;     // limite padrão de linhas por resposta da API
const LOTE = 500;        // linhas por gravação em lote
const PARALELO = 4;      // páginas lidas ao mesmo tempo na primeira leitura

const hhmm = (t) => (t ? String(t).slice(0, 5) : t);

/* ---------- Conversão banco ↔ aplicativo ---------- */
export function linhaParaRegistro(l) {
  return {
    id: l.id, tipo: l.tipo === 'cochilo' ? 'cochilo' : 'noite', dataDormir: l.data_dormir, horaDormir: hhmm(l.hora_dormir), dataAcordar: l.data_acordar, horaAcordar: hhmm(l.hora_acordar),
    latencia: l.latencia, despertares: l.despertares, tempoAcordado: l.tempo_acordado, sensacao: l.sensacao,
    obs: l.obs || '', demo: !!l.demo, criadoEm: l.criado_em, atualizadoEm: l.atualizado_em,
    ...(l.apagado ? { apagado: true } : {}),
  };
}
export function registroParaLinha(r, userId) {
  return {
    id: r.id, user_id: userId, tipo: r.tipo === 'cochilo' ? 'cochilo' : 'noite', data_dormir: r.dataDormir, hora_dormir: r.horaDormir, data_acordar: r.dataAcordar, hora_acordar: r.horaAcordar,
    latencia: r.latencia, despertares: r.despertares, tempo_acordado: r.tempoAcordado, sensacao: r.sensacao,
    obs: r.obs || '', demo: !!r.demo, criado_em: r.criadoEm, apagado: false,
  };
}
export function linhaParaPerfil(l) {
  return {
    metas: { metaHoras: Number(l.meta_horas), horaDormir: hhmm(l.hora_dormir), horaAcordar: hhmm(l.hora_acordar), latencia: l.latencia },
    prefs: { nome: l.nome || '', mascote: l.mascote, boasVindas: l.boas_vindas },
    dicas: Array.isArray(l.dicas_praticando) ? l.dicas_praticando : [],
  };
}
const MAPA_PERFIL = { metaHoras: 'meta_horas', horaDormir: 'hora_dormir', horaAcordar: 'hora_acordar', latencia: 'latencia', nome: 'nome', mascote: 'mascote', boasVindas: 'boas_vindas', dicas: 'dicas_praticando' };
export function perfilParaLinha(parcial) {
  const out = {};
  for (const [k, v] of Object.entries(parcial)) if (MAPA_PERFIL[k]) out[MAPA_PERFIL[k]] = v;
  return out;
}

/** Erro que vale a pena tentar de novo (rede, servidor ocupado) × erro definitivo (dado recusado). */
export function erroTemporario(error) {
  if (!error) return false;
  const st = Number(error.status || error.code);
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  if (/failed to fetch|network|load failed|timeout|fetch/i.test(String(error.message || ''))) return true;
  return !st || st === 401 || st === 408 || st === 429 || st >= 500; // 401: sessão sendo renovada
}
function falhar(error, contexto) {
  const e = new Error(`${contexto}: ${error.message || error}`);
  e.temporario = erroTemporario(error); e.original = error;
  throw e;
}

/* ---------- Leitura ---------- */
/**
 * Lê as noites que mudaram desde `desde` (ISO) — ou todas, se `desde` for null —, incluindo
 * as marcadas como apagadas, em páginas na ordem (atualizado_em, id). Mesmo modelo do Proficiency Study:
 * a cada visita só chega o que mudou; 30 anos (≈ 11 mil noites) só são lidos na primeira vez.
 */
export async function lerMudancas(desde = null, aoProgresso) {
  let qc = supabase.from(T_REG).select('id', { count: 'exact', head: true });
  if (desde) qc = qc.gte('atualizado_em', desde);
  const { count, error } = await qc;
  if (error) falhar(error, 'Contagem dos registros');
  const total = count || 0;
  // Primeira leitura (sem cópia local): páginas em paralelo, como antes. 30 anos ≈ 11 páginas.
  if (!desde) return lerTudoEmParalelo(total, aoProgresso);
  const out = [];
  let chave = null; // posição dentro desta leitura: [atualizado_em, id]
  for (;;) {
    let q = supabase.from(T_REG).select(COLUNAS_REG)
      .order('atualizado_em', { ascending: true }).order('id', { ascending: true }).limit(PAGINA);
    if (chave) q = q.or(`atualizado_em.gt."${chave[0]}",and(atualizado_em.eq."${chave[0]}",id.gt.${chave[1]})`);
    else if (desde) q = q.gte('atualizado_em', desde);
    const { data, error: e } = await q;
    if (e) falhar(e, 'Leitura dos registros');
    if (!data.length) break;
    data.forEach((l) => out.push(linhaParaRegistro(l)));
    const u = data[data.length - 1];
    chave = [u.atualizado_em, u.id];
    if (aoProgresso && total) aoProgresso(Math.min(total, out.length), total);
    if (data.length < PAGINA) break;
  }
  return out;
}

async function lerTudoEmParalelo(total, aoProgresso) {
  const inicios = []; for (let i = 0; i < total; i += PAGINA) inicios.push(i);
  const paginas = new Array(inicios.length);
  let feitas = 0;
  for (let i = 0; i < inicios.length; i += PARALELO) {
    const grupo = inicios.slice(i, i + PARALELO);
    const res = await Promise.all(grupo.map(async (de) => {
      const { data, error } = await supabase.from(T_REG).select(COLUNAS_REG)
        .order('atualizado_em', { ascending: true }).order('id', { ascending: true }).range(de, de + PAGINA - 1);
      if (error) falhar(error, 'Leitura dos registros');
      return data;
    }));
    res.forEach((p, j) => { paginas[i + j] = p; });
    feitas += grupo.length;
    if (aoProgresso && total) aoProgresso(Math.min(total, feitas * PAGINA), total);
  }
  // Linha que mudou durante a leitura pode vir repetida: fica a versão mais nova.
  const porId = new Map();
  for (const l of paginas.flat()) { const ex = porId.get(l.id); if (!ex || l.atualizado_em >= ex.atualizado_em) porId.set(l.id, l); }
  return [...porId.values()].map(linhaParaRegistro);
}

/** Lê todas as noites vivas (sem as apagadas). */
export async function lerRegistros(aoProgresso) {
  return (await lerMudancas(null, aoProgresso)).filter((r) => !r.apagado);
}

export async function lerPerfil(userId) {
  const { data, error } = await supabase.from(T_PERFIL).select('*').eq('id', userId).maybeSingle();
  if (error) falhar(error, 'Leitura do perfil');
  if (data) return linhaParaPerfil(data);
  // Perfil ausente (conta criada antes do gatilho): cria agora com os valores padrão.
  const { data: novo, error: e2 } = await supabase.from(T_PERFIL).insert({ id: userId }).select('*').single();
  if (e2) falhar(e2, 'Criação do perfil');
  return linhaParaPerfil(novo);
}

export async function lerConversa() {
  const { data, error } = await supabase.from(T_CONVERSA).select('mensagens').maybeSingle();
  if (error) falhar(error, 'Leitura da conversa');
  return data && Array.isArray(data.mensagens) ? data.mensagens : [];
}

/* ---------- Gravação ---------- */
export async function gravarRegistros(lista, userId) {
  for (let i = 0; i < lista.length; i += LOTE) {
    const linhas = lista.slice(i, i + LOTE).map((r) => registroParaLinha(r, userId));
    const { error } = await supabase.from(T_REG).upsert(linhas, { onConflict: 'id' });
    if (error) falhar(error, 'Gravação de registros');
  }
}
/** Marca como apagadas (os outros aparelhos recebem a exclusão; o pg_cron remove de vez após 30 dias). */
export async function excluirRegistros(ids) {
  for (let i = 0; i < ids.length; i += LOTE) {
    const { error } = await supabase.from(T_REG).update({ apagado: true, obs: '' }).in('id', ids.slice(i, i + LOTE));
    if (error) falhar(error, 'Exclusão de registros');
  }
}
export async function excluirTodosRegistros(userId) {
  const { error } = await supabase.from(T_REG).update({ apagado: true, obs: '' }).eq('user_id', userId).eq('apagado', false);
  if (error) falhar(error, 'Exclusão de todos os registros');
}
export async function gravarPerfil(parcial, userId) {
  const linha = perfilParaLinha(parcial);
  if (!Object.keys(linha).length) return;
  const { error } = await supabase.from(T_PERFIL).update(linha).eq('id', userId);
  if (error) falhar(error, 'Gravação do perfil');
}
export async function gravarConversa(mensagens, userId) {
  const { error } = await supabase.from(T_CONVERSA).upsert({ user_id: userId, mensagens }, { onConflict: 'user_id' });
  if (error) falhar(error, 'Gravação da conversa');
}

/* ---------- Ajustes (chave → valor) ---------- */
export async function lerAjustes() {
  const { data, error } = await supabase.from(T_AJUSTES).select('chave,valor');
  if (error) falhar(error, 'Leitura dos ajustes');
  return Object.fromEntries((data || []).map((a) => [a.chave, a.valor]));
}
export async function gravarAjustes(mapa, userId) {
  const linhas = Object.entries(mapa).map(([chave, valor]) => ({ user_id: userId, chave, valor }));
  if (!linhas.length) return;
  const { error } = await supabase.from(T_AJUSTES).upsert(linhas, { onConflict: 'user_id,chave' });
  if (error) falhar(error, 'Gravação dos ajustes');
}

/* ---------- Conta ---------- */
/** Exclui a conta e tudo o que está nela (função excluir_minha_conta no banco). */
export async function excluirConta() {
  const { error } = await supabase.rpc('excluir_minha_conta');
  if (error) falhar(error, 'Exclusão da conta');
}
