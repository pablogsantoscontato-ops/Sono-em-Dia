/* ==========================================================
   Sono em Dia — módulo único de datas
   Todas as regras de calendário (anos bissextos, dias do mês,
   noites que atravessam a meia-noite) ficam centralizadas aqui.
   Trabalhamos com "dia serial" (dias desde 1970-01-01) e
   minutos de relógio local, evitando erros de fuso/horário de verão.
   ========================================================== */

export const NOMES_MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const MESES_CURTOS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
export const DIAS_SEMANA = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];
export const DIAS_CURTOS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

/** Ano bissexto: divisível por 4, exceto séculos não divisíveis por 400. */
export function ehBissexto(ano) {
  return (ano % 4 === 0 && ano % 100 !== 0) || ano % 400 === 0;
}

/** Quantidade real de dias do mês (mes de 1 a 12). Fevereiro nunca é fixo. */
export function diasNoMes(mes, ano) {
  if (mes === 2) return ehBissexto(ano) ? 29 : 28;
  return [4, 6, 9, 11].includes(mes) ? 30 : 31;
}

export function diasNoAno(ano) { return ehBissexto(ano) ? 366 : 365; }

const pad = (n) => String(n).padStart(2, '0');

/** Data de inauguração do site (primeiro commit do repositório, 10/12/2026).
    Nenhuma data do site — registros, calendário, filtros, listas — começa antes dela. */
export const INAUGURACAO = '2026-12-10';
export const INAUGURACAO_BR = '10/12/2026';
/** Garante que a data não fique antes da inauguração. */
export const naoAntesDaInauguracao = (iso) => (iso && iso < INAUGURACAO ? INAUGURACAO : iso);

/** Converte 'AAAA-MM-DD' em {a, m, d} validando datas impossíveis. */
export function lerData(iso) {
  if (typeof iso !== 'string') return null;
  const r = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!r) return null;
  const a = +r[1], m = +r[2], d = +r[3];
  if (a < 1900 || a > 2200 || m < 1 || m > 12 || d < 1 || d > diasNoMes(m, a)) return null;
  return { a, m, d };
}

export const dataValida = (iso) => lerData(iso) !== null;

/** 'HH:MM' -> minutos desde 00:00, ou null se inválido. */
export function lerHora(hhmm) {
  if (typeof hhmm !== 'string') return null;
  const r = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!r) return null;
  const h = +r[1], m = +r[2];
  if (h > 23 || m > 59) return null;
  return h * 60 + m;
}

export const horaValida = (h) => lerHora(h) !== null;
export const paraISO = (a, m, d) => `${a}-${pad(m)}-${pad(d)}`;
export const paraHora = (min) => { const x = ((min % 1440) + 1440) % 1440; return `${pad(Math.floor(x / 60))}:${pad(x % 60)}`; };

/** Dia serial (algoritmo de calendário gregoriano proléptico). */
export function serial(a, m, d) {
  const y = m <= 2 ? a - 1 : a;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const mp = (m + 9) % 12;
  const doy = Math.floor((153 * mp + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

export function deSerial(z) {
  z += 719468;
  const era = Math.floor(z / 146097);
  const doe = z - era * 146097;
  const yoe = Math.floor((doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365);
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100));
  const mp = Math.floor((5 * doy + 2) / 153);
  const d = doy - Math.floor((153 * mp + 2) / 5) + 1;
  const m = mp < 10 ? mp + 3 : mp - 9;
  const a = yoe + era * 400 + (m <= 2 ? 1 : 0);
  return { a, m, d };
}

export function serialISO(iso) { const x = lerData(iso); return x ? serial(x.a, x.m, x.d) : NaN; }
export function isoDeSerial(s) { const x = deSerial(s); return paraISO(x.a, x.m, x.d); }

export function somarDias(iso, n) { return isoDeSerial(serialISO(iso) + n); }
export function diferencaDias(isoA, isoB) { return serialISO(isoB) - serialISO(isoA); }

/** Soma meses respeitando o último dia real do mês (31/01 + 1 mês = 28 ou 29/02). */
export function somarMeses(iso, n) {
  const x = lerData(iso);
  let total = x.a * 12 + (x.m - 1) + n;
  const a = Math.floor(total / 12), m = (total % 12) + 1;
  return paraISO(a, m, Math.min(x.d, diasNoMes(m, a)));
}

/** Dia da semana (0 = domingo). 1970-01-01 foi quinta-feira. */
export function diaSemana(iso) { return ((serialISO(iso) % 7) + 11) % 7; }

/** Instante absoluto em minutos de relógio local (dia serial * 1440 + minutos). */
export function minutosAbs(iso, hhmm) {
  const s = serialISO(iso), h = lerHora(hhmm);
  if (Number.isNaN(s) || h === null) return NaN;
  return s * 1440 + h;
}

export function deMinutosAbs(total) {
  const s = Math.floor(total / 1440);
  return { data: isoDeSerial(s), hora: paraHora(total - s * 1440) };
}

/** Soma minutos a uma data+hora sem erro na virada de dia, mês e ano. */
export function somarMinutos(iso, hhmm, minutos) { return deMinutosAbs(minutosAbs(iso, hhmm) + minutos); }

/** Minutos entre dois instantes (data+hora). */
export function duracaoMin(dataIni, horaIni, dataFim, horaFim) {
  return minutosAbs(dataFim, horaFim) - minutosAbs(dataIni, horaIni);
}

/* O dia do site vai de 00:00 a 00:00 no horário de Brasília, qualquer que seja o fuso do aparelho. */
export const FUSO = 'America/Sao_Paulo';
let fmtFuso = null;
export function agora(d = new Date()) {
  try {
    fmtFuso = fmtFuso || new Intl.DateTimeFormat('en-US', { timeZone: FUSO, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' });
    const p = Object.fromEntries(fmtFuso.formatToParts(d).map((x) => [x.type, x.value]));
    const h = +p.hour % 24;
    return { data: paraISO(+p.year, +p.month, +p.day), hora: `${pad(h)}:${pad(+p.minute)}`, h };
  } catch {
    return { data: paraISO(d.getFullYear(), d.getMonth() + 1, d.getDate()), hora: `${pad(d.getHours())}:${pad(d.getMinutes())}`, h: d.getHours() };
  }
}
export const hojeISO = () => agora().data;

export function inicioMes(iso) { const x = lerData(iso); return paraISO(x.a, x.m, 1); }
export function fimMes(iso) { const x = lerData(iso); return paraISO(x.a, x.m, diasNoMes(x.m, x.a)); }

/* ---------- Formatação ---------- */
export function fmtData(iso) { const x = lerData(iso); return x ? `${pad(x.d)}/${pad(x.m)}/${x.a}` : '—'; }
export function fmtDataCurta(iso) { const x = lerData(iso); return x ? `${pad(x.d)}/${pad(x.m)}` : '—'; }
export function fmtDataLonga(iso) {
  const x = lerData(iso); if (!x) return '—';
  const t = `${DIAS_SEMANA[diaSemana(iso)]}, ${x.d} de ${NOMES_MESES[x.m - 1]} de ${x.a}`;
  return t[0].toUpperCase() + t.slice(1);
}
export function fmtDataMedia(iso) { const x = lerData(iso); return x ? `${x.d} ${MESES_CURTOS[x.m - 1]}` : '—'; }
export function fmtMesAno(a, m) { return `${NOMES_MESES[m - 1]} de ${a}`; }

/** 450 -> "7h 30min"; negativos com sinal. */
export function fmtDur(min, curto = false) {
  if (min === null || min === undefined || Number.isNaN(min)) return '—';
  const neg = Math.round(min) < 0; let v = Math.round(Math.abs(min));
  const h = Math.floor(v / 60), m = v % 60;
  let s;
  if (curto) s = !h ? `${m}min` : m ? `${h}h${pad(m)}` : `${h}h`;
  else s = h && m ? `${h}h ${m}min` : h ? `${h}h` : `${m}min`;
  return (neg ? '−' : '') + s;
}
export const fmtHoras = (min, casas = 1) => (min / 60).toFixed(casas).replace('.', ',');

/** Converte "dd/mm/aaaa" em ISO (com validação), útil para busca. */
export function brParaISO(txt) {
  const r = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/.exec((txt || '').trim());
  if (!r) return null;
  let a = r[3] ? +r[3] : lerData(hojeISO()).a; if (a < 100) a += 2000;
  const iso = paraISO(a, +r[2], +r[1]);
  return dataValida(iso) ? iso : null;
}
