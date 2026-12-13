/* ==========================================================
   Operações de banco (Supabase/PostgreSQL) — todas centralizadas aqui.
   O restante do site não conhece nomes de tabelas nem colunas.
   ========================================================== */
import { supabase } from './supabase.js';

const T_REG = 'registros_sono', T_PERFIL = 'perfis', T_CONVERSA = 'conversas_assistente';
const COLUNAS_REG = 'id,data_dormir,hora_dormir,data_acordar,hora_acordar,latencia,despertares,tempo_acordado,sensacao,obs,demo,criado_em,atualizado_em';
const PAGINA = 1000;     // limite padrão de linhas por resposta da API
const LOTE = 500;        // linhas por gravação em lote
const PARALELO = 4;      // páginas lidas ao mesmo tempo

const hhmm = (t) => (t ? String(t).slice(0, 5) : t);

/* ---------- Conversão banco ↔ aplicativo ---------- */
export function linhaParaRegistro(l) {
  return {
    id: l.id, dataDormir: l.data_dormir, horaDormir: hhmm(l.hora_dormir), dataAcordar: l.data_acordar, horaAcordar: hhmm(l.hora_acordar),
    latencia: l.latencia, despertares: l.despertares, tempoAcordado: l.tempo_acordado, sensacao: l.sensacao,
    obs: l.obs || '', demo: !!l.demo, criadoEm: l.criado_em, atualizadoEm: l.atualizado_em,
  };
}
export function registroParaLinha(r, userId) {
  return {
    id: r.id, user_id: userId, data_dormir: r.dataDormir, hora_dormir: r.horaDormir, data_acordar: r.dataAcordar, hora_acordar: r.horaAcordar,
    latencia: r.latencia, despertares: r.despertares, tempo_acordado: r.tempoAcordado, sensacao: r.sensacao,
    obs: r.obs || '', demo: !!r.demo, criado_em: r.criadoEm,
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
async function lerRegistrosPagina(de) {
  const { data, error } = await supabase.from(T_REG).select(COLUNAS_REG).order('data_dormir', { ascending: true }).range(de, de + PAGINA - 1);
  if (error) falhar(error, 'Leitura dos registros');
  return data;
}

/** Lê todos os registros da pessoa em páginas paralelas (30 anos ≈ 11 mil linhas ≈ 12 páginas). */
export async function lerRegistros(aoProgresso) {
  const { count, error } = await supabase.from(T_REG).select('id', { count: 'exact', head: true });
  if (error) falhar(error, 'Contagem dos registros');
  const total = count || 0;
  const inicios = []; for (let i = 0; i < total; i += PAGINA) inicios.push(i);
  const paginas = new Array(inicios.length);
  let feitas = 0;
  for (let i = 0; i < inicios.length; i += PARALELO) {
    const grupo = inicios.slice(i, i + PARALELO);
    const res = await Promise.all(grupo.map(lerRegistrosPagina));
    res.forEach((p, j) => { paginas[i + j] = p; });
    feitas += grupo.length;
    if (aoProgresso) aoProgresso(Math.min(total, feitas * PAGINA), total);
  }
  return paginas.flat().map(linhaParaRegistro);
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
export async function excluirRegistros(ids) {
  for (let i = 0; i < ids.length; i += LOTE) {
    const { error } = await supabase.from(T_REG).delete().in('id', ids.slice(i, i + LOTE));
    if (error) falhar(error, 'Exclusão de registros');
  }
}
export async function excluirTodosRegistros(userId) {
  const { error } = await supabase.from(T_REG).delete().eq('user_id', userId);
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
