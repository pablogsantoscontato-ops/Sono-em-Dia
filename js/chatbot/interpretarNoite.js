/* ==========================================================
   Leitor de noites do Assistente do Sono (sem dependências).
   Entende frases livres como "05 às 09 hoje", "dormi 23 acordei 7",
   "acordei 9 dormi 1", "das 11 às 7", "dormi 2330 e acordei agora".
   - Horas com ou sem "h", "hs", ":" (7, 07, 7h, 7:15, 7h15, 715, 2330).
   - Ordem livre: palavras-chave (dormi, deitei, acordei, levantei…) dão o papel
     de cada horário; sem elas, o primeiro horário é o de dormir.
   - Horas ambíguas (1 a 12) são resolvidas pela duração mais plausível
     (perto de 8h), preferindo acordar de manhã.
   O resultado é sempre confirmado com a pessoa antes de salvar.
   ========================================================== */

const pad = (n) => String(n).padStart(2, '0');
const hhmm = (min) => `${pad(Math.floor(min / 60) % 24)}:${pad(min % 60)}`;
const lerHHMM = (s) => { const m = /^(\d{1,2}):(\d{2})$/.exec(s || ''); return m ? +m[1] * 60 + +m[2] : null; };

export function normalizarFrase(txt) {
  return String(txt || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[–—]/g, '-').replace(/-/g, ' - ')
    .replace(/[^a-z0-9:/\-\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

const PALAVRAS_DORMIR = new Set(['dormi', 'deitei', 'adormeci', 'capotei', 'apaguei', 'cochilei', 'deitado', 'dormido', 'deitada', 'dormida']);
// Cochilo: a palavra decide o tipo e muda a duração esperada (perto de 45 min, de dia).
const PALAVRAS_COCHILO = new Set(['cochilo', 'cochilei', 'cochilinho', 'cochilada', 'cochilar', 'soneca', 'sonequinha', 'sesta', 'sestinha']);
const PALAVRAS_ACORDAR = new Set(['acordei', 'levantei', 'despertei', 'acordado', 'acordada']);
const CONECTORES = new Set(['as', 'a', 'ate', 'ao', '-', 'e']);
const ANTES_DURACAO = new Set(['por', 'durante', 'em', 'daqui', 'uns', 'umas', 'quase', 'mais', 'menos', 'cerca']);
const UNIDADE_H = new Set(['h', 'hs', 'hr', 'hrs']);
const UNIDADE_HORA = new Set(['hora', 'horas']);
const PLANEJAMENTO = /\b(se|vou|vai|devo|deveria|preciso|precisar|pretendo|quero|queria|quanto|quantas|quantos|qual|que horas|calcula|calcular)\b/;

export function sensacaoDe(n) {
  // Mesma escala do site (C.SENSACOES): 1 muito cansado … 5 muito disposto.
  if (/exaust|destruid|muito cansad|pessim|acabad/.test(n)) return 1;
  if (/otim|muito bem|muito dispost|renovad|muito descansad|bem descansad/.test(n)) return 5;
  if (/(?<!des)cansad|\bmal\b|sonolent|com sono/.test(n)) return 2;
  if (/descansad|dispost|\bbem\b/.test(n)) return 4;
  if (/normal|mais ou menos|\bok\b|regular|razoavel/.test(n)) return 3;
  return null;
}

/** Lê um número de horário a partir de tokens[i]. Retorna {h, m, fixo, fim, unidade} ou null. */
function lerNumero(tk, i) {
  const t = tk[i];
  let h, m = 0, fixo = false, unidade = null, j = i + 1;
  let r;
  if ((r = /^(\d{1,2}):(\d{2})$/.exec(t))) { h = +r[1]; m = +r[2]; fixo = r[1].length === 2 && r[1][0] === '0'; }
  else if ((r = /^(\d{1,2})(h|hs|hr|hrs)(\d{2})?$/.exec(t))) { h = +r[1]; m = +(r[3] || 0); unidade = 'h'; fixo = r[1].length === 2 && r[1][0] === '0'; }
  else if ((r = /^(\d{3,4})$/.exec(t))) { h = Math.floor(+t / 100); m = +t % 100; fixo = t.length === 4; }
  else if ((r = /^(\d{1,2})$/.exec(t))) { h = +t; fixo = t.length === 2 && t[0] === '0'; }
  else return null;
  // unidade separada: "7 h", "7 horas"
  if (!unidade && UNIDADE_H.has(tk[j])) { unidade = 'h'; j++; }
  else if (!unidade && UNIDADE_HORA.has(tk[j])) { unidade = 'horas'; j++; }
  if (tk[j] === 'min' || tk[j] === 'minutos' || tk[j] === 'minuto') return { minutos: true, fim: j + 1 };
  // "e meia", "e 30", "e 15 min"
  if (tk[j] === 'e' && tk[j + 1] === 'meia' && tk[j + 2] !== 'noite') { m = 30; j += 2; }
  else if (tk[j] === 'e' && /^\d{2}$/.test(tk[j + 1] || '') && +tk[j + 1] < 60 && !PALAVRAS_ACORDAR.has(tk[j + 2])) {
    m = +tk[j + 1]; j += 2;
    if (tk[j] === 'min' || tk[j] === 'minutos') j++;
  }
  // período do dia
  let periodo = null;
  if ((tk[j] === 'da' || tk[j] === 'de') && ['manha', 'madrugada', 'tarde', 'noite'].includes(tk[j + 1])) { periodo = tk[j + 1]; j += 2; }
  if (h > 23 || m > 59) return { invalido: true, fim: j };
  if (h > 12 || h === 0) fixo = true;
  if (periodo === 'tarde' && h < 12) { h += 12; fixo = true; }
  else if (periodo === 'noite') { if (h === 12) h = 0; else if (h >= 6 && h < 12) h += 12; fixo = true; }
  else if (periodo === 'manha' || periodo === 'madrugada') { if (h === 12) h = 0; fixo = true; }
  return { h, m, fixo, unidade, fim: j };
}

/** Candidatos (em minutos) para um horário: ambíguo → manhã e noite. */
function candidatos(x) {
  const base = x.h * 60 + x.m;
  if (x.fixo || x.agora) return [base];
  if (x.h === 12) return [12 * 60 + x.m, x.m];
  return [base, base + 12 * 60];
}
const manha = (w) => w >= 4 * 60 && w < 13 * 60;
const tarde = (s) => s >= 12 * 60 && s < 20 * 60;
function penalidade(s, w, cochilo = false) {
  const dur = (w - s + 1440) % 1440;
  if (dur === 0) return Infinity;
  if (cochilo) {
    let p = Math.abs(dur - 45);
    if (dur > 3 * 60) p += 300;
    if (dur > 8 * 60) p += 2000;
    if (s < 9 * 60 || s >= 20 * 60) p += 120; // cochilo costuma ser de dia
    return p;
  }
  let p = Math.abs(dur - 480);
  if (dur < 60) p += 1200;
  if (dur >= 13 * 60) p += 600;
  if (!manha(w)) p += 1;
  if (tarde(s)) p += 1;
  return p;
}
function resolverPar(xs, xw, cochilo = false) {
  let melhor = null;
  for (const s of candidatos(xs)) for (const w of candidatos(xw)) {
    const p = penalidade(s, w, cochilo);
    if (!melhor || p < melhor.p) melhor = { s, w, p };
  }
  return melhor && melhor.p !== Infinity ? melhor : null;
}
function escolherUm(x, papel, dur) {
  // com duração: o par (dormir, acordar) mais plausível
  const cs = candidatos(x);
  let melhor = null;
  for (const c of cs) {
    const s = papel === 's' ? c : (c - dur + 2880) % 1440;
    const w = papel === 'w' ? c : (c + dur) % 1440;
    const p = (manha(w) ? 0 : 2) + (tarde(s) ? 1 : 0);
    if (!melhor || p < melhor.p) melhor = { s, w, p };
  }
  return melhor;
}

/**
 * Interpreta uma frase. Opções: agora ('HH:MM'), faltando ({horaDormir} ou {horaAcordar}).
 * Retorna null (não é registro) ou
 *  {tipo:'registrar', horaDormir, horaAcordar, dia, sensacao}
 *  {tipo:'faltaAcordar', horaDormir|duracao, dia} / {tipo:'faltaDormir', horaAcordar, dia}
 *  {tipo:'invalido'}
 */
export function interpretarNoite(texto, { agora = null, faltando = null } = {}) {
  const n = normalizarFrase(texto);
  if (!n) return null;
  const tk = n.split(' ');
  const agoraMin = lerHHMM(agora);

  const horarios = []; // {h,m,fixo,papel,conector,pos,fim}
  let duracao = null, invalido = false, temPassado = false, papelPend = null, conectorDesde = false;
  let cochilo = false, noite = false;
  for (let i = 0; i < tk.length; i++) {
    const t = tk[i];
    if (PALAVRAS_COCHILO.has(t)) { cochilo = true; if (t === 'cochilei') temPassado = true; if (!horarios.length) papelPend = papelPend || 's'; continue; }
    if (t === 'tirei' || t === 'dei' || t === 'fiz') { if (PALAVRAS_COCHILO.has(tk[i + 1]) || PALAVRAS_COCHILO.has(tk[i + 2])) temPassado = true; continue; }
    if ((t === 'noite' || t === 'noites') && !['meia', 'da', 'de', 'boa', 'essa', 'esta', 'nesta', 'nessa', '-'].includes(tk[i - 1])) noite = true;
    if (PALAVRAS_DORMIR.has(t)) { papelPend = 's'; temPassado = true; continue; }
    if (PALAVRAS_ACORDAR.has(t)) { papelPend = 'w'; temPassado = true; continue; }
    if (t === 'fui' && ['dormir', 'deitar', 'pra', 'para', 'me'].includes(tk[i + 1])) { papelPend = 's'; temPassado = true; i++; continue; }
    if (t === 'peguei' && tk[i + 1] === 'no' && tk[i + 2] === 'sono') { papelPend = 's'; temPassado = true; i += 2; continue; }
    if (t === 'sai' && tk[i + 1] === 'da' && tk[i + 2] === 'cama') { papelPend = 'w'; temPassado = true; i += 2; continue; }
    if (CONECTORES.has(t) && horarios.length) { conectorDesde = true; continue; }
    if (t.includes('/') || tk[i - 1] === 'dia') continue; // datas
    if (t === 'agora') {
      if (agoraMin === null) continue;
      horarios.push({ h: Math.floor(agoraMin / 60), m: agoraMin % 60, agora: true, fixo: true, papel: papelPend, conector: conectorDesde, fim: i + 1 });
      papelPend = null; conectorDesde = false; continue;
    }
    if (t === 'meia' && (tk[i + 1] === 'noite' || (tk[i + 1] === '-' && tk[i + 2] === 'noite'))) {
      horarios.push({ h: 0, m: 0, fixo: true, papel: papelPend, conector: conectorDesde, fim: i + (tk[i + 1] === '-' ? 3 : 2) });
      i += tk[i + 1] === '-' ? 2 : 1; papelPend = null; conectorDesde = false; continue;
    }
    if (t === 'meio' && tk[i + 1] === 'dia') {
      horarios.push({ h: 12, m: 0, fixo: true, papel: papelPend, conector: conectorDesde, fim: i + 2 });
      i += 1; papelPend = null; conectorDesde = false; continue;
    }
    if (!/^\d/.test(t)) continue;
    const x = lerNumero(tk, i);
    if (!x) continue;
    if (x.minutos) { i = x.fim - 1; continue; }
    if (x.invalido) { invalido = true; i = x.fim - 1; continue; }
    const ant = tk[i - 1];
    const ehDuracao = (x.unidade && ANTES_DURACAO.has(ant)) || (x.unidade === 'horas' && (PALAVRAS_DORMIR.has(ant) || tk[x.fim] === 'de' && tk[x.fim + 1] === 'sono'));
    if (ehDuracao) {
      duracao = x.h * 60 + x.m;
      if (PALAVRAS_DORMIR.has(ant)) papelPend = null;
      i = x.fim - 1; continue;
    }
    horarios.push({ ...x, papel: papelPend, conector: conectorDesde });
    papelPend = null; conectorDesde = false;
    i = x.fim - 1;
  }

  // "noite" e "cochilo" juntos (ex.: "registrar cochilo, não noite"): vale o cochilo
  if (cochilo) noite = false;
  const dia = tk.includes('anteontem') ? 'anteontem' : tk.includes('ontem') && !tk.includes('hoje') ? 'ontem' : tk.includes('hoje') ? 'hoje' : null;

  // Completar um registro que ficou faltando um horário.
  if (faltando) {
    const x = horarios[0];
    if (!x) return null;
    const coch = !!faltando.cochilo;
    if (faltando.duracao) {
      const r = escolherUm(x, 'w', faltando.duracao);
      return { tipo: 'registrar', horaDormir: hhmm(r.s), horaAcordar: hhmm(r.w), dia: faltando.dia ?? dia, sensacao: sensacaoDe(n), cochilo: coch };
    }
    const conhecido = lerHHMM(faltando.horaDormir ?? faltando.horaAcordar);
    if (conhecido === null) return null;
    const fixoC = { h: Math.floor(conhecido / 60), m: conhecido % 60, fixo: true };
    const par = faltando.horaDormir ? resolverPar(fixoC, x, coch) : resolverPar(x, fixoC, coch);
    if (!par) return { tipo: 'invalido' };
    return { tipo: 'registrar', horaDormir: hhmm(par.s), horaAcordar: hhmm(par.w), dia: faltando.dia ?? dia, sensacao: sensacaoDe(n), cochilo: coch };
  }

  // É um registro? Palavra no passado (dormi, acordei…) ou intervalo "X às Y" sem cara de pergunta.
  if (/\b(meta|objetivo)\b/.test(n)) return null;
  const intervalo = horarios.length >= 2 && (horarios[1].conector || dia);
  if (!temPassado) {
    if (!intervalo || PLANEJAMENTO.test(n) || /\?/.test(texto) || /\b(dormir|deitar|acordar)\b/.test(n)) return null;
  }
  if (invalido) return { tipo: 'invalido' };

  let s = horarios.find((x) => x.papel === 's');
  let w = horarios.find((x) => x.papel === 'w');
  const livres = horarios.filter((x) => !x.papel);
  if (!s && livres.length && (!w || livres[0] !== w)) s = livres.shift();
  if (!w && livres.length) w = livres.shift();
  if (s && w && s === w) w = null;
  // "acordei 7 ... 23" → o horário livre é o de dormir
  if (!s && w && livres.length) s = livres.shift();

  const fimUsado = Math.max(0, ...[s, w].filter(Boolean).map((x) => x.fim || 0));
  const sensacao = sensacaoDe(tk.slice(fimUsado).join(' '));

  const comTipo = (o) => ({ ...o, cochilo: cochilo || tipoProvavel({ ...o, noite }) === 'cochilo', ...(cochilo ? { tipoDito: true } : noite ? { tipoDito: true } : {}) });
  if (s && w) {
    const par = resolverPar(s, w, cochilo);
    if (!par) return { tipo: 'invalido' };
    return comTipo({ tipo: 'registrar', horaDormir: hhmm(par.s), horaAcordar: hhmm(par.w), dia, sensacao });
  }
  if ((s || w) && duracao) {
    const r = escolherUm(s || w, s ? 's' : 'w', duracao);
    return comTipo({ tipo: 'registrar', horaDormir: hhmm(r.s), horaAcordar: hhmm(r.w), dia, sensacao });
  }
  if (!temPassado) return null;
  if (s) {
    const c = candidatos(s);
    const hs = cochilo ? (c.find((m) => m >= 9 * 60 && m < 20 * 60) ?? c[0]) : c.length > 1 && !(s.h >= 6 && s.h <= 11) ? c[0] : c[c.length - 1];
    return { tipo: 'faltaAcordar', horaDormir: hhmm(hs), dia, cochilo };
  }
  if (w) {
    const c = candidatos(w);
    return { tipo: 'faltaDormir', horaAcordar: hhmm(cochilo ? (c.find((m) => m >= 9 * 60 && m < 21 * 60) ?? c[0]) : c.find(manha) ?? c[0]), dia, cochilo };
  }
  if (duracao && horarios.length === 0) return { tipo: 'faltaAcordar', duracao, dia, cochilo };
  if (cochilo && temPassado && !horarios.length) return { tipo: 'faltaDormir', semHorario: true, dia, cochilo };
  return null;
}

/**
 * Noite ou cochilo? Palavra dita vence ("cochilei", "noite"). Sem palavra:
 * sono curto (até 3 horas) que começou de dia (09:00 a 19:59) é cochilo; o resto é noite.
 */
export function tipoProvavel({ horaDormir, horaAcordar, cochilo = false, noite = false }) {
  if (cochilo) return 'cochilo';
  if (noite) return 'noite';
  const s = lerHHMM(horaDormir), w = lerHHMM(horaAcordar);
  if (s === null || w === null) return 'noite';
  const dur = (w - s + 1440) % 1440;
  return dur > 0 && dur <= 180 && s >= 9 * 60 && s < 20 * 60 ? 'cochilo' : 'noite';
}

/* ---------- Data da noite: o dia (00:00–00:00, Brasília) em que a pessoa deitou ---------- */
function somarDiasISO(iso, n) {
  const [a, m, d] = iso.split('-').map(Number);
  const t = new Date(Date.UTC(a, m - 1, d + n));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}
/**
 * "ontem"/"anteontem" valem para o dia em que deitou (ontem 12 até 19 → deitou ontem).
 * Sem dia (ou "hoje"): o último horário de deitar que já passou — às 08:47, "23h" foi ontem e "05h" foi hoje.
 */
export function dataDaNoite({ dia = null, horaDormir, hoje, agora }) {
  if (dia === 'ontem') return somarDiasISO(hoje, -1);
  if (dia === 'anteontem') return somarDiasISO(hoje, -2);
  const hd = lerHHMM(horaDormir), ag = lerHHMM(agora);
  if (hd === null || ag === null) return hoje;
  return hd <= ag ? hoje : somarDiasISO(hoje, -1);
}

/* ---------- Tempo para pegar no sono (minutos), em número ou texto ---------- */
const NUM_PALAVRA = { zero: 0, um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, treze: 13, quatorze: 14, catorze: 14, quinze: 15, dezesseis: 16, dezessete: 17, dezoito: 18, dezenove: 19, vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, noventa: 90 };
export const LATENCIA_MAX = 240;

/**
 * "10", "uns 15 min", "meia hora", "1h30", "uma hora e meia", "entre 10 e 20", "na hora".
 * Retorna minutos (0 a 240) ou null se não entender.
 */
export function interpretarLatencia(texto) {
  let n = normalizarFrase(texto);
  if (!n) return null;
  if (/\b(na hora|imediat|instant|nada|nenhum|zero)\b/.test(n) && !/\d/.test(n)) return 0;
  if (/\b(rapidinho|rapido|logo|ligeiro)\b/.test(n) && !/\d/.test(n) && !/\b(meia|hora|minuto)/.test(n)) return 5;
  // números por extenso → dígitos ("quarenta e cinco" → 45, "uma hora e meia" → 1 hora e meia)
  n = n.replace(/\b(vinte|trinta|quarenta|cinquenta) e (um|uma|dois|duas|tres|quatro|cinco|seis|sete|oito|nove)\b/g, (_, a, b) => String(NUM_PALAVRA[a] + NUM_PALAVRA[b]));
  n = n.replace(/\b[a-z]+\b/g, (w) => (w in NUM_PALAVRA && !(w === 'um' || w === 'uma') ? String(NUM_PALAVRA[w]) : w));
  n = n.replace(/\b(um|uma) (hora|h)\b/g, '1 $2');
  n = n.replace(/\b(\d+)h(\d{1,2})\b/g, '$1 h $2').replace(/\b(\d+)(h|hs|min|mins|m)\b/g, '$1 $2');
  let total = null;
  // intervalo: "entre 10 e 20", "10 a 20", "10-20"
  const iv = /\b(\d{1,3})\s*(?:e|a|ate|-|ou)\s*(\d{1,3})\s*(min|minutos?|m)?\b/.exec(n);
  const horas = /\b(\d{1,2})\s*(?:h|hs|hora|horas)\b(?:\s*(?:e\s*)?(meia|\d{1,2})\s*(?:min|minutos?)?)?/.exec(n);
  if (horas) total = +horas[1] * 60 + (horas[2] === 'meia' ? 30 : +(horas[2] || 0));
  else if (/\bmeia hora\b/.test(n)) total = 30;
  else if (/\bhora\b/.test(n) && !/\d/.test(n)) total = 60;
  else if (iv && +iv[2] > +iv[1] && !/\b(hora|h)\b/.test(n)) total = Math.round((+iv[1] + +iv[2]) / 2);
  else {
    const m = /\b(\d{1,3})\b/.exec(n);
    if (m) total = +m[1];
  }
  if (total === null || !Number.isFinite(total) || total < 0 || total > LATENCIA_MAX) return null;
  return total;
}
