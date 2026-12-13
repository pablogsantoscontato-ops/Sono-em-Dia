/* ==========================================================
   Assistente do Sono — motor local (sem APIs, sem servidores de IA).
   Palavras-chave + pontuação de intenções + confirmação Sim/Não,
   respostas montadas a partir dos dados reais do usuário.
   ========================================================== */
import * as D from '../datas.js';
import * as C from '../calculos.js';
import { metas, registros, lerBruto, gravarBruto, removerBruto, apagarTudo } from '../armazenamento.js';
import { detectarComando, prepararComando, executarAcao } from './acoes.js';
import { interpretarNoite, interpretarLatencia, sensacaoDe } from './interpretarNoite.js';
import { normalizarMensagem } from './normalizar.js';
import { confirmacaoExata, TEXTO_APAGADO, TEXTO_CANCELADO } from './apagarTudo.js';

/* ---------- Limites (fáceis de ajustar) ---------- */
export const LIMITES = {
  MAX_CARACTERES: 300,
  INTERVALO_MIN_MS: 1000,
  MAX_POR_MINUTO: 20,
  MAX_HISTORICO: 100,
  MAX_NA_TELA: 50,
  MAX_BYTES_HISTORICO: 200 * 1024,
  MAX_RESPOSTA: 720,
  ATRASO_DIGITANDO_MS: 650,
};
const CHAVE = 'chat';
export const AVISO_MEDICO = 'Sou informativo e não substituo avaliação médica: não faço diagnósticos nem indico medicamentos.';

/* ---------- Estado compartilhado (página e mascote usam o mesmo) ---------- */
const estado = { mensagens: [], pendente: null, respondendo: false, envios: [] };
const assinantes = new Set();
export const getEstado = () => estado;
export function assinar(fn) { assinantes.add(fn); return () => assinantes.delete(fn); }
const avisar = (evento) => assinantes.forEach((fn) => { try { fn(evento); } catch (e) { console.error(e); } });

function carregar() {
  estado.mensagens = []; estado.pendente = null;
  try {
    const bruto = lerBruto(CHAVE);
    if (!bruto) return;
    const o = JSON.parse(bruto);
    if (Array.isArray(o.mensagens)) estado.mensagens = o.mensagens.filter((m) => m && typeof m.texto === 'string').slice(-LIMITES.MAX_HISTORICO);
    if (o.pendente && typeof o.pendente === 'object') estado.pendente = o.pendente;
  } catch { estado.mensagens = []; }
}
carregar();
/** Relê o histórico salvo (usado depois de restaurar um backup). */
export function recarregarHistorico() { carregar(); avisar('limpo'); }

/* ---------- Normalização ---------- */
export { normalizarMensagem };

/* ---------- Catálogo de intenções (adicione novas aqui) ---------- */
const INTENCOES = [
  {
    id: 'duracao', nome: 'Duração do sono', exemplo: 'Quantas horas dormi esta semana?',
    frases: ['quantas horas', 'quanto dormi', 'quanto tempo dormi', 'sono suficiente', 'minha media de sono', 'total do mes', 'horas de sono', 'dormi ontem', 'ultima noite', 'dormi essa semana', 'dormi esta semana', 'quanto eu dormi'],
    palavras: ['duracao', 'dormi', 'horas', 'total', 'media', 'suficiente'],
    confirmar: (c) => c.periodo === 'mes' ? 'Entendi que você quer saber o total de horas dormidas neste mês. É isso?'
      : c.periodo === 'mesPassado' ? 'Entendi que você quer saber o total de horas dormidas no mês passado. É isso?'
      : c.periodo === 'semanaPassada' ? 'Entendi que você quer saber sua média de sono na semana passada (de 8 a 14 dias atrás). É isso?'
      : c.periodo === 'ontem' ? 'Entendi que você quer saber quanto dormiu na última noite registrada. É isso?'
        : 'Entendi que você quer saber sua média de sono desta semana. É isso?',
  },
  {
    id: 'cansaco', nome: 'Cansaço e sonolência', exemplo: 'Por que estou acordando cansado?',
    frases: ['acordei cansado', 'acordo cansado', 'acordando cansado', 'muito sono durante o dia', 'sem energia', 'sono durante o dia'],
    palavras: ['cansad', 'exaust', 'fadiga', 'sonolen', 'esgotad', 'indisposto', 'moido'],
    confirmar: () => 'Entendi que você quer entender por que tem se sentido cansado(a). É isso?',
  },
  {
    id: 'insonia', nome: 'Dificuldade para dormir', exemplo: 'Não consigo dormir, o que faço?',
    frases: ['nao consigo dormir', 'demoro para dormir', 'demoro pra dormir', 'fico acordado', 'dificuldade para dormir', 'perco o sono', 'acordo de madrugada', 'nao durmo', 'custo a dormir'],
    palavras: ['insonia', 'insone', 'pegar no sono', 'demoro', 'rolando'],
    confirmar: () => 'Entendi que você está com dificuldade para pegar no sono e quer orientações. É isso?',
  },
  {
    id: 'horario', nome: 'Horário para dormir', exemplo: 'Se eu dormir agora e precisar acordar em 6 horas?',
    frases: ['que horas dormir', 'que horas devo dormir', 'quando devo dormir', 'preciso acordar', 'melhor horario', 'hora de dormir', 'se eu dormir', 'que horas deitar', 'acordar cedo', 'acordar em', 'acordar as', 'que horas acordar', 'dormir agora'],
    palavras: ['horario', 'deitar', 'acordar', 'despertador', 'planejar', 'calcular', 'calculadora'],
    confirmar: (c) => c.calc ? `Entendi que você quer calcular quanto vai dormir ${c.calc.descricao}. É isso?`
      : c.horaAcordar ? `Entendi que você quer saber que horas deitar para acordar às ${c.horaAcordar}. É isso?`
        : 'Entendi que você quer saber o melhor horário para dormir de acordo com suas metas. É isso?',
  },
  {
    id: 'metas', nome: 'Metas e progresso', exemplo: 'Estou conseguindo atingir minha meta?',
    frases: ['minha meta', 'meu objetivo', 'atingir a meta', 'bati a meta', 'estou conseguindo', 'cumprir a meta', 'sequencia'],
    palavras: ['meta', 'metas', 'objetivo', 'progresso', 'atingi', 'sequencia'],
    confirmar: () => 'Entendi que você quer ver como está o progresso das suas metas. É isso?',
  },
  {
    id: 'estatisticas', nome: 'Estatísticas e evolução', exemplo: 'Como está minha evolução?',
    frases: ['minha evolucao', 'como esta minha evolucao', 'estou dormindo bem', 'ultimos dias', 'minha semana', 'minhas estatisticas', 'comparar com a semana passada', 'compare', 'compara', 'com a passada', 'com a anterior', 'melhorei', 'piorei', 'como estou'],
    palavras: ['evolucao', 'estatistica', 'estatisticas', 'comparacao', 'comparar', 'compare', 'compara', 'versus', 'regularidade', 'grafico', 'tendencia', 'resumo', 'melhorei', 'piorei'],
    confirmar: (c) => c.bem ? 'Entendi que você quer saber se está dormindo bem, olhando média, regularidade e meta. É isso?'
      : 'Entendi que você quer ver sua evolução em relação à semana anterior. É isso?',
  },
  {
    id: 'melhorar', nome: 'Dicas para dormir melhor', exemplo: 'Como posso dormir melhor?',
    frases: ['dormir melhor', 'melhorar o sono', 'melhorar meu sono', 'qualidade do sono', 'higiene do sono', 'me de dicas', 'alguma dica'],
    palavras: ['dica', 'dicas', 'rotina', 'habito', 'habitos', 'melhorar', 'conselho'],
    confirmar: () => 'Entendi que você quer dicas práticas para dormir melhor. É isso?',
  },
  {
    id: 'site', nome: 'Como usar o site', exemplo: 'Como registro uma noite anterior?',
    frases: ['como registro', 'como registrar', 'como usar', 'como funciona', 'exportar', 'importar', 'backup', 'apagar meus dados', 'onde ficam meus dados', 'como edito', 'como excluo'],
    palavras: ['registrar', 'editar', 'excluir', 'backup', 'exportar', 'importar', 'site', 'calendario', 'configuracoes'],
    confirmar: () => 'Entendi que você tem uma dúvida sobre como usar o site. É isso?',
  },
];
const SAUDACOES = ['oi', 'ola', 'bom dia', 'boa tarde', 'boa noite', 'tudo bem', 'e ai', 'hey', 'opa', 'eai', 'salve'];
const AGRADECIMENTOS = ['obrigado', 'obrigada', 'valeu', 'agradeco', 'brigado', 'obg', 'vlw', 'muito obrigado'];
const SIM = ['sim', 's', 'isso', 'isso mesmo', 'exato', 'claro', 'correto', 'certo', 'pode ser', 'ss', 'aham', 'yes', 'positivo', 'isso ai', 'sim sim', 'com certeza'];
const NAO = ['nao', 'n', 'nao e isso', 'outra coisa', 'errado', 'negativo', 'nope', 'na', 'nao nao', 'nada disso', 'nao era isso'];

/* ---------- Extração de contexto (período, horários, calculadora) ---------- */
function extrairContexto(n) {
  const c = {};
  if (/mes passado|ultimo mes|mes anterior/.test(n)) c.periodo = 'mesPassado';
  else if (/semana passada|ultima semana|semana anterior/.test(n)) c.periodo = 'semanaPassada';
  else if (/\bmes\b|mensal/.test(n)) c.periodo = 'mes';
  else if (/ontem|ultima noite|essa noite|esta noite|hoje/.test(n)) c.periodo = 'ontem';
  else c.periodo = 'semana';
  if (/dormindo bem|estou bem|como estou/.test(n)) c.bem = true;

  const mDur = /(?:em|daqui a|daqui|por|durante)\s*(\d{1,2})\s*(?:h|hr|hrs|hora|horas)\b(?:\s*e\s*(\d{1,2})\s*(?:m|min|minutos?)\b)?/.exec(n)
    || /(\d{1,2})\s*(?:h|hora|horas)\s*(?:e\s*(\d{1,2})\s*(?:min|minutos?))?\s*de sono/.exec(n);
  const mAc = /acordar\s*(?:as|a|para as|ate as)?\s*(\d{1,2})(?:\s*(?::|h)\s*(\d{2}))?\s*(?:h|horas)?(?!\s*(?:h|hora|horas|min))/.exec(n);
  const mDorm = /(?:dormir|deitar)\s*(?:as|a)\s*(\d{1,2})(?:\s*(?::|h)\s*(\d{2}))?/.exec(n);
  const agoraTxt = /agora/.test(n);

  const hora = (h, m) => { const H = +h, M = +(m || 0); return H <= 23 && M <= 59 ? D.paraHora(H * 60 + M) : null; };
  let horaAcordar = null;
  if (mAc && !/acordar\s*em/.test(n)) horaAcordar = hora(mAc[1], mAc[2]);
  const horaDormir = mDorm ? hora(mDorm[1], mDorm[2]) : null;
  if (horaAcordar) c.horaAcordar = horaAcordar;

  if (mDur || (horaAcordar && (agoraTxt || horaDormir))) {
    const ag = D.agora();
    const p = { data: ag.data, hora: horaDormir || ag.hora, latencia: metas().latencia };
    if (mDur) { p.modo = 'duracao'; p.horas = +mDur[1]; p.minutos = +(mDur[2] || 0); }
    else { p.modo = 'horario'; p.horaAcordar = horaAcordar; }
    const quando = horaDormir ? `dormindo às ${horaDormir}` : 'dormindo agora';
    const ate = p.modo === 'duracao' ? `e acordando em ${D.fmtDur(p.horas * 60 + p.minutos)}` : `e acordando às ${horaAcordar}`;
    c.calc = { params: p, descricao: `${quando} ${ate}` };
  }
  return c;
}

/* ---------- Identificação da intenção ---------- */
export function identificarIntencao(texto) {
  const n = normalizarMensagem(texto);
  const tokens = n.split(' ');
  const temTermo = (lista) => lista.some((t) => (t.includes(' ') ? n.includes(t) : tokens.includes(t)));
  const ehSaudacao = temTermo(SAUDACOES);
  const ehAgradecimento = temTermo(AGRADECIMENTOS);

  const pontos = INTENCOES.map((it) => {
    let p = 0;
    it.frases.forEach((f) => { if (n.includes(f)) p += 3 + f.split(' ').length * 0.25; });
    it.palavras.forEach((w) => {
      if (w.includes(' ')) { if (n.includes(w)) p += 1.5; }
      else if (tokens.some((t) => t === w || (w.length >= 5 && t.startsWith(w)))) p += 1.5;
    });
    return { id: it.id, pontos: p };
  }).filter((x) => x.pontos > 0).sort((a, b) => b.pontos - a.pontos);

  const ctx = extrairContexto(n);
  if (ctx.calc) { const h = pontos.find((x) => x.id === 'horario'); if (h) h.pontos += 3; else pontos.push({ id: 'horario', pontos: 4 }); pontos.sort((a, b) => b.pontos - a.pontos); }

  return { normalizado: n, ranking: pontos, ctx, ehSaudacao, ehAgradecimento };
}

/* ---------- Consulta aos dados reais ---------- */
export function consultarDadosSono() {
  const ind = C.indicadores();
  const todos = registros();
  const lat7 = ind.lista7.filter((r) => r.latencia !== null);
  return {
    ...ind, total: todos.length,
    latenciaMedia: lat7.length ? lat7.reduce((a, r) => a + r.latencia, 0) / lat7.length : null,
    sensacoes: C.contagemSensacao(ind.lista7),
    metasCfg: metas(),
  };
}

const h = (min) => D.fmtDur(min);
const SEM_DADOS = 'Ainda não encontrei registros suficientes para isso. Registre algumas noites em "Registrar sono" e eu passo a responder com os seus números.';

/* ---------- Respostas ---------- */
const RESPOSTAS = {
  duracao(ctx, d) {
    if (ctx.periodo === 'mesPassado') {
      const hoje = D.lerData(D.hojeISO());
      const m = C.totalMes(D.paraISO(hoje.m === 1 ? hoje.a - 1 : hoje.a, hoje.m === 1 ? 12 : hoje.m - 1, 1));
      if (!m.n) return `Não há registros em ${D.fmtMesAno(m.a, m.m)}.`;
      return `Em ${D.fmtMesAno(m.a, m.m)} você somou ${h(m.total)} de sono efetivo em ${m.n} ${m.n === 1 ? 'noite registrada' : 'noites registradas'}. Média de ${h(m.media)} por noite registrada.`;
    }
    if (ctx.periodo === 'semanaPassada') {
      const fim = D.somarDias(D.hojeISO(), -7), ini = D.somarDias(D.hojeISO(), -13);
      const r = C.resumo(C.noPeriodo(ini, fim));
      if (!r.n) return `Não há registros na semana passada (${D.fmtData(ini)} a ${D.fmtData(fim)}).`;
      return `Na semana passada (${D.fmtData(ini)} a ${D.fmtData(fim)}) você registrou ${r.n} ${r.n === 1 ? 'noite' : 'noites'}, somando ${h(r.total)} de sono. Média de ${h(r.media)} por noite, contra uma meta de ${h(d.meta)}. Atingiu a meta em ${r.atingidas} de ${r.n} ${r.n === 1 ? 'noite' : 'noites'}.`;
    }
    if (ctx.periodo === 'mes') {
      const m = d.mes;
      if (!m.n) return `Ainda não há registros em ${D.fmtMesAno(m.a, m.m)} (sem registros neste período).`;
      return `Em ${D.fmtMesAno(m.a, m.m)} você somou ${h(m.total)} de sono efetivo em ${m.n} ${m.n === 1 ? 'noite registrada' : 'noites registradas'} (o mês tem ${m.dias} dias). Média de ${h(m.media)} por noite registrada.`;
    }
    if (ctx.periodo === 'ontem') {
      const u = d.ultimo;
      if (!u) return SEM_DADOS;
      const e = C.efetivo(u), diff = e - d.meta;
      const vsMeta = `Isso está ${diff >= 0 ? h(diff) + ' acima' : h(-diff) + ' abaixo'} da sua meta de ${h(d.meta)}.`;
      if (u.itens) {
        const nc = u.cochilos.length, coch = `${nc === 1 ? 'um cochilo' : `${nc} cochilos`} de ${h(u.minCochilos)}`;
        if (!u.noite) return `Em ${D.fmtData(u.dataDormir)} você registrou só ${coch}. ${vsMeta}`;
        return `Na noite de ${D.fmtData(u.dataDormir)} você deitou às ${u.noite.horaDormir} e acordou às ${u.noite.horaAcordar}: cerca de ${h(u.minNoite)} de sono. Com ${coch}, foram ${h(e)} no dia. ${vsMeta}`;
      }
      return `Na noite de ${D.fmtData(u.dataDormir)} você deitou às ${u.horaDormir} e acordou às ${u.horaAcordar}: ${h(C.naCama(u))} na cama e cerca de ${h(e)} de sono efetivo. Isso está ${diff >= 0 ? h(diff) + ' acima' : h(-diff) + ' abaixo'} da sua meta de ${h(d.meta)}.`;
    }
    const s = d.semana;
    if (!s.n) return 'Não há registros nos últimos 7 dias. ' + SEM_DADOS;
    return `Nos últimos 7 dias você registrou ${s.n} ${s.n === 1 ? 'noite' : 'noites'}, somando ${h(s.total)} de sono. Sua média é de ${h(s.media)} por noite, contra uma meta de ${h(d.meta)}. Você atingiu a meta em ${s.atingidas} de ${s.n} ${s.n === 1 ? 'noite' : 'noites'}.`;
  },
  cansaco(ctx, d) {
    const s = d.semana;
    let txt = 'O cansaço pode ter várias causas gerais: poucas horas de sono, horários irregulares, despertares durante a noite, cafeína ou telas perto da hora de dormir.';
    if (s.n) {
      txt += ` Nos seus dados, a média dos últimos 7 dias é ${h(s.media)} (meta: ${h(d.meta)})`;
      if (s.media < d.meta - 30) txt += ', abaixo do que você planejou — esse pode ser um ponto importante';
      if (d.regularidade.score !== null && d.regularidade.score < 60) txt += `, e seus horários estão ${d.regularidade.rotulo.toLowerCase()}`;
      txt += '.';
      const cans = d.sensacoes.c[0] + d.sensacoes.c[1];
      if (cans) txt += ` Você marcou que acordou cansado(a) em ${cans} das últimas noites.`;
    }
    return txt + ' Se o cansaço for frequente mesmo dormindo bem, procure um profissional de saúde.';
  },
  insonia(ctx, d) {
    let txt = 'Algumas orientações gerais de higiene do sono: mantenha horários parecidos, evite telas e cafeína à noite, deixe o quarto escuro e silencioso e, se não conseguir dormir em uns 20 minutos, levante e faça algo calmo até sentir sono.';
    if (d.latenciaMedia !== null) txt += ` Nos últimos dias você levou em média ${Math.round(d.latenciaMedia)} min para pegar no sono.`;
    return txt + ' Se a dificuldade persistir por semanas, converse com um profissional de saúde.';
  },
  horario(ctx, d) {
    const m = d.metasCfg;
    if (ctx.calc) {
      const r = C.calcularIntervalo(ctx.calc.params);
      if (!r.ok) return 'Não consegui calcular: ' + r.erro;
      const quando = r.acordar.data !== r.data ? ` (${D.fmtDataCurta(r.acordar.data)})` : '';
      let txt = `Dormindo às ${r.hora}, você acordaria às ${r.acordar.hora}${quando}: ${h(r.intervalo)} na cama e cerca de ${h(r.sono)} de sono, considerando ${r.latencia} min para pegar no sono. `;
      txt += r.diff >= 0 ? `Isso cobre sua meta de ${h(r.meta)} (sobra ${h(r.diff)}).` : `Faltariam ${h(-r.diff)} para sua meta de ${h(r.meta)}; para atingi-la, o ideal seria deitar às ${r.dormirIdeal.hora}.`;
      return txt + ' É uma estimativa e não garante a qualidade do sono.';
    }
    const acordar = ctx.horaAcordar || m.horaAcordar;
    const base = D.hojeISO();
    const sug = C.sugerirDormir(base, acordar, [Math.round(m.metaHoras * 60), 9 * 60, 7.5 * 60, 7 * 60].filter((v, i, a) => a.indexOf(v) === i), m.latencia);
    const lista = sug.map((s) => `${s.deitar.hora} para ~${h(s.duracao)}`).join('; ');
    return `Para acordar às ${acordar}, considerando ${m.latencia} min para pegar no sono, você poderia deitar: ${lista}. Sua meta atual é ${h(Math.round(m.metaHoras * 60))}. Use o Planejador de Sono para mais opções — os horários são estimativas.`;
  },
  metas(ctx, d) {
    const s = d.semana;
    let txt = `Sua meta é de ${h(d.meta)} por noite, deitando às ${d.metasCfg.horaDormir} e acordando às ${d.metasCfg.horaAcordar}.`;
    if (!s.n) return txt + ' Ainda não há registros nos últimos 7 dias para medir o progresso.';
    txt += ` Nos últimos 7 dias você atingiu a meta em ${s.atingidas} de ${s.n} ${s.n === 1 ? 'noite registrada' : 'noites registradas'} (${s.pct}%), com média de ${h(s.media)}.`;
    if (d.sequencia.atual) txt += ` Você está em uma sequência de ${d.sequencia.atual} ${d.sequencia.atual === 1 ? 'noite' : 'noites'} seguidas na meta!`;
    if (d.evolucao !== null) txt += d.evolucao >= 0 ? ` Você dormiu ${h(d.evolucao)} a mais por noite do que na semana anterior.` : ` Você dormiu ${h(-d.evolucao)} a menos por noite do que na semana anterior.`;
    return txt;
  },
  estatisticas(ctx, d) {
    const s = d.semana;
    if (!s.n) return SEM_DADOS;
    if (ctx.bem) {
      const partes = [`Sua média dos últimos 7 dias é ${h(s.media)} (meta: ${h(d.meta)})`];
      partes.push(d.regularidade.score !== null ? `a regularidade dos horários está "${d.regularidade.rotulo.toLowerCase()}" (${d.regularidade.score}/100)` : 'ainda não há dados suficientes para medir a regularidade');
      partes.push(`e você atingiu a meta em ${s.pct}% das noites`);
      const bom = s.media >= d.meta && (d.regularidade.score ?? 70) >= 60;
      return partes.join(', ') + '. ' + (bom ? 'No geral, seus números estão bons — continue assim!' : 'Há espaço para melhorar: tente aproximar a média da meta e manter horários parecidos.');
    }
    if (d.evolucao === null) return `Nos últimos 7 dias sua média foi ${h(s.media)}. Ainda não há registros suficientes na semana anterior para comparar.`;
    const ant = d.semanaAnterior;
    return `Nos últimos 7 dias sua média foi ${h(s.media)}; na semana anterior, ${h(ant.media)}. ` + (d.evolucao >= 0 ? `Você está dormindo ${h(d.evolucao)} a mais por noite.` : `Você está dormindo ${h(-d.evolucao)} a menos por noite.`) + ` Meta atingida em ${s.atingidas} de ${s.n} ${s.n === 1 ? 'noite' : 'noites'}.`;
  },
  melhorar(ctx, d) {
    let foco = '';
    if (d.regularidade.score !== null && d.regularidade.score < 60) foco = ' Pelos seus dados, o maior ganho deve vir de horários mais regulares.';
    else if (d.semana.n && d.semana.media < d.meta - 30) foco = ' Pelos seus dados, tente antecipar um pouco a hora de deitar para chegar mais perto da meta.';
    return 'Dicas práticas: 1) durma e acorde em horários parecidos, inclusive no fim de semana; 2) deixe o celular longe da cama e evite telas 1 hora antes; 3) quarto escuro, silencioso e fresco; 4) evite cafeína no fim do dia; 5) pegue luz natural pela manhã.' + foco + ' Veja mais na página Dicas.';
  },
  site() {
    return 'O jeito mais rápido de registrar é me mandar os horários, como "Dormi às 23:00 e acordei às 07:00". Também dá para usar o cartão "Como foi a noite passada?" no Dashboard ou a página "Registrar sono" (botão + no celular), que aceita noites anteriores. Para editar ou excluir, use o histórico dessa página ou toque no dia no Calendário. Para guardar seus dados, peça "baixar cópia dos meus dados" ou vá em Configurações → Cópia de segurança.';
  },
};

export function gerarResposta(intencaoId, ctx) {
  const d = consultarDadosSono();
  const fn = RESPOSTAS[intencaoId];
  let txt = fn ? fn(ctx || {}, d) : 'Não entendi muito bem.';
  if (['cansaco', 'insonia'].includes(intencaoId)) txt += ' ' + AVISO_MEDICO;
  if (txt.length > LIMITES.MAX_RESPOSTA) txt = txt.slice(0, LIMITES.MAX_RESPOSTA - 1) + '…';
  return txt;
}

/* ---------- Histórico ---------- */
export function salvarHistorico() {
  if (estado.mensagens.length > LIMITES.MAX_HISTORICO) estado.mensagens = estado.mensagens.slice(-LIMITES.MAX_HISTORICO);
  let json = JSON.stringify({ mensagens: estado.mensagens, pendente: estado.pendente });
  while (json.length * 2 > LIMITES.MAX_BYTES_HISTORICO && estado.mensagens.length > 4) {
    estado.mensagens = estado.mensagens.slice(Math.ceil(estado.mensagens.length / 4));
    json = JSON.stringify({ mensagens: estado.mensagens, pendente: estado.pendente });
  }
  for (let tent = 0; tent < 4; tent++) {
    try { gravarBruto(CHAVE, json); return true; }
    catch {
      estado.mensagens = estado.mensagens.slice(Math.floor(estado.mensagens.length / 2));
      json = JSON.stringify({ mensagens: estado.mensagens, pendente: estado.pendente });
    }
  }
  return false;
}
export function limparHistorico() {
  estado.mensagens = []; estado.pendente = null; estado.respondendo = false;
  removerBruto(CHAVE);
  avisar('limpo');
}

let seq = 0;
function adicionar(de, texto, botoes) {
  const m = { id: 'm' + Date.now().toString(36) + (seq++), de, texto: String(texto), t: Date.now() };
  if (botoes && botoes.length) { m.botoes = botoes; m.usado = false; }
  estado.mensagens.push(m);
  salvarHistorico();
  avisar('mensagem');
  return m;
}
const nomeIntencao = (id) => (INTENCOES.find((i) => i.id === id) || {}).nome || id;

/* ---------- Confirmação Sim / Não ---------- */
export function pedirConfirmacao(intencaoId, ctx, alternativas) {
  const it = INTENCOES.find((i) => i.id === intencaoId);
  const m = adicionar('bot', it.confirmar(ctx || {}), [{ rotulo: 'Sim', tipo: 'sim' }, { rotulo: 'Não', tipo: 'nao' }]);
  estado.pendente = { tipo: 'confirmar', intencao: intencaoId, ctx, alternativas, msg: m.id };
  salvarHistorico();
}
function perguntarQual(ids, ctx) {
  const m = adicionar('bot', `Fiquei em dúvida. Você quis dizer: ${ids.map(nomeIntencao).join(' ou ')}?`,
    ids.map((id) => ({ rotulo: nomeIntencao(id), tipo: 'intencao', valor: id })).concat([{ rotulo: 'Nenhuma delas', tipo: 'nao' }]));
  estado.pendente = { tipo: 'escolher', ctx, alternativas: ids, msg: m.id };
  salvarHistorico();
}
const VER_SUGESTOES = { rotulo: 'Ver sugestões', tipo: 'sugestoes' };
function exemplos() { return [VER_SUGESTOES]; }
function naoEntendi() {
  estado.pendente = null;
  adicionar('bot', 'Desculpe, não entendi. Para registrar uma noite, mande os horários, por exemplo: "Dormi às 23:00 e acordei às 07:00" ou "Ontem, das 22:00 às 03:00". Também respondo sobre média, metas, evolução, horários e dicas. Toque em "Sugestões" para ver tudo o que eu sei fazer.', exemplos());
}
function marcarUsado(msgId) {
  const m = estado.mensagens.find((x) => x.id === msgId);
  if (m) m.usado = true;
}

/** Trata Sim/Não (botão ou digitado). Resolve true se a mensagem foi uma resposta à confirmação. */
export async function tratarRespostaConfirmacao(n, viaBotao) {
  const p = estado.pendente;
  if (!p) return false;
  const ehSim = SIM.includes(n) || /^(salvar|salva|pode salvar|confirmo|confirmar|pode|manda|baixar|apagar|apaga|mudar|substituir)$/.test(n);
  const ehNao = NAO.includes(n) || /^(cancelar|cancela|deixa|deixa pra la|agora nao|manter|corrigir|corrige|errado)$/.test(n);
  // Trocar noite ↔ cochilo antes de salvar ("É um cochilo", "foi uma noite", "cochilo").
  const troca = /^(?:(?:e|foi|era|na verdade|nao,?)\s*)?(?:(?:e|foi|era)\s+)?(?:um |uma )?(cochilo|soneca|noite)$/.exec(n);
  if (troca && p.tipo === 'acao' && p.acao === 'registrar') {
    marcarUsado(p.msg);
    estado.pendente = null;
    const d = p.dados;
    aplicarComando({ tipo: 'registrar', horaDormir: d.horaDormir, horaAcordar: d.horaAcordar, dataDormir: d.dataDormir, sensacao: d.sensacao, cochilo: troca[1] !== 'noite' });
    return true;
  }
  if (!viaBotao && !ehSim && !ehNao) return false;
  if (['completar', 'latencia', 'sensacao'].includes(p.tipo) && !ehNao) return false;
  marcarUsado(p.msg);
  if (p.tipo === 'apagarTudo') { // botão Cancelar (nunca apaga por aqui: só digitando "Eu confirmo")
    estado.pendente = null;
    adicionar('bot', 'Tudo bem, não apaguei nada.');
    return true;
  }
  if (['completar', 'latencia', 'sensacao'].includes(p.tipo)) {
    estado.pendente = null;
    adicionar('bot', 'Tudo bem, não registrei nada.');
    return true;
  }
  if (p.tipo === 'acao' && p.acao === 'registrar') {
    // Salvar → primeiro pergunta o tempo para pegar no sono; "Corrigir" pergunta de novo.
    // Depois: como acordou (se ainda não disse) e a confirmação do registro completo.
    if (ehSim && !p.latenciaOk) { perguntarLatencia(p.dados, '', !!p.dados.sensacao); return true; }
    if (!ehSim && p.latenciaOk) { perguntarLatencia(p.dados, 'Sem problema. ', false); return true; }
  }
  if (p.tipo === 'acao') {
    estado.pendente = null;
    if (ehSim) { const r = await executarAcao(p.acao, p.dados); adicionar('bot', r.texto, r.botoes); }
    else if (p.acao === 'registrar') adicionar('bot', 'Tudo bem, não salvei. Se algum horário ficou errado, me mande de novo, por exemplo: "Dormi às 23:00 e acordei às 07:00".');
    else adicionar('bot', 'Tudo bem, não fiz nenhuma alteração.');
    return true;
  }
  if (ehSim && p.tipo === 'confirmar') {
    estado.pendente = null;
    adicionar('bot', gerarResposta(p.intencao, p.ctx));
    return true;
  }
  if (ehNao && p.tipo === 'escolher') {
    estado.pendente = null;
    adicionar('bot', 'Tudo bem! Reescreva sua pergunta com outras palavras ou veja as sugestões.', exemplos());
    return true;
  }
  if (ehNao || (ehSim && p.tipo === 'escolher')) {
    estado.pendente = null;
    const outras = (p.alternativas || []).filter((id) => id !== p.intencao);
    const lista = outras.length ? outras : INTENCOES.map((i) => i.id).filter((id) => id !== p.intencao).slice(0, 5);
    const m = adicionar('bot', 'Desculpe! Talvez você quis perguntar sobre um destes assuntos. Escolha um ou reescreva sua pergunta com outras palavras:',
      lista.map((id) => ({ rotulo: nomeIntencao(id), tipo: 'intencao', valor: id })));
    estado.pendente = { tipo: 'escolher', ctx: p.ctx, alternativas: lista, msg: m.id };
    salvarHistorico();
    return true;
  }
  return false;
}

/* ---------- Limites de uso ---------- */
export function aplicarLimites(texto) {
  const t = String(texto || '').trim();
  if (!t) return { ok: false, silencioso: true };
  if (estado.respondendo) return { ok: false, motivo: 'Aguarde eu terminar de responder.' };
  if (t.length > LIMITES.MAX_CARACTERES) return { ok: false, motivo: `Sua mensagem tem ${t.length} caracteres. O limite é ${LIMITES.MAX_CARACTERES} — tente resumir um pouco.` };
  const agora = Date.now();
  estado.envios = estado.envios.filter((x) => agora - x < 60000);
  const ultimo = estado.envios[estado.envios.length - 1];
  if (ultimo && agora - ultimo < LIMITES.INTERVALO_MIN_MS) return { ok: false, motivo: 'Calma! Espere um segundinho entre as mensagens.' };
  if (estado.envios.length >= LIMITES.MAX_POR_MINUTO) return { ok: false, motivo: 'Você enviou muitas mensagens em pouco tempo. Aguarde um minuto, por favor.' };
  estado.envios.push(agora);
  return { ok: true, texto: t };
}

/* ---------- Comandos (ações) ---------- */
function aplicarComando(cmd) {
  const p = prepararComando(cmd);
  if (!p) return false;
  if (p.completar) {
    const m = adicionar('bot', p.texto, p.botoes);
    estado.pendente = { tipo: 'completar', falta: p.completar.falta, dados: p.completar.dados, msg: m.id };
    salvarHistorico();
  } else if (p.confirmarFrase) {
    const m = adicionar('bot', p.texto, p.botoes);
    estado.pendente = { tipo: 'apagarTudo', msg: m.id };
    salvarHistorico();
  } else if (p.confirmar) {
    const m = adicionar('bot', p.texto, [{ rotulo: p.rotuloSim || 'Sim', tipo: 'sim' }, ...(p.extras || []), { rotulo: p.rotuloNao || 'Não', tipo: 'nao' }]);
    estado.pendente = { tipo: 'acao', acao: p.confirmar.acao, dados: p.confirmar.dados, msg: m.id };
    salvarHistorico();
  } else {
    adicionar('bot', p.texto, p.botoes);
    if (p.navegar) irPara(p.navegar, p.ancora);
  }
  return true;
}
function irPara(destino, ancora) {
  setTimeout(() => {
    location.hash = destino;
    if (ancora) setTimeout(() => document.getElementById(ancora)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 500);
  }, 450);
}

/* ---------- Tempo para pegar no sono (perguntado depois de "Salvar") ---------- */
function perguntarLatencia(dados, prefixo = '', sensacaoDada = false) {
  const m = adicionar('bot', `${prefixo}Quanto tempo você levou, em média, para pegar no sono? Pode responder em número ou do seu jeito, como "15 minutos" ou "meia hora".`,
    ['5 min', '15 min', '30 min'].map((t) => ({ rotulo: t, tipo: 'texto', valor: t })).concat([{ rotulo: 'Cancelar', tipo: 'nao' }]));
  estado.pendente = { tipo: 'latencia', dados, sensacaoDada, msg: m.id };
  salvarHistorico();
}
function receberLatencia(texto) {
  const p = estado.pendente;
  const min = interpretarLatencia(texto);
  marcarUsado(p.msg);
  const naCama = C.naCama(p.dados);
  if (min === null || min >= naCama) {
    const motivo = min === null ? 'Não entendi o tempo.' : `Esse tempo é maior que as ${D.fmtDur(naCama)} que você ficou na cama.`;
    const m = adicionar('bot', `${motivo} Escreva, por exemplo, "10", "20 minutos" ou "meia hora".`, [{ rotulo: 'Cancelar', tipo: 'nao' }]);
    estado.pendente = { ...p, msg: m.id };
    salvarHistorico();
    return;
  }
  const dados = { ...p.dados, latencia: min };
  if (p.sensacaoDada) confirmarRegistro(dados);
  else perguntarSensacao(dados);
}

/* ---------- Como acordou (mesmas opções do site) ---------- */
const BOTOES_SENSACAO = C.SENSACOES.map((s) => ({ rotulo: s.rotulo, tipo: 'texto', valor: s.rotulo }))
  .concat([{ rotulo: 'Pular', tipo: 'texto', valor: 'Pular' }, { rotulo: 'Cancelar', tipo: 'nao' }]);
function perguntarSensacao(dados, texto) {
  const m = adicionar('bot', texto || `E como você se sentiu ao acordar${C.ehCochilo(dados) ? ' do cochilo' : ''}? Toque numa opção ou escreva do seu jeito.`, BOTOES_SENSACAO);
  estado.pendente = { tipo: 'sensacao', dados, msg: m.id };
  salvarHistorico();
}
const PULAR = /^(pular|pula|pule|nao sei|sei la|tanto faz|prefiro nao dizer|sem resposta|nenhuma|deixa em branco)$/;
function receberSensacao(texto) {
  const p = estado.pendente;
  const n = normalizarMensagem(texto);
  marcarUsado(p.msg);
  const num = /^[1-5]$/.test(n) ? +n : null;
  const v = num || sensacaoDe(n);
  if (!v && !PULAR.test(n)) return perguntarSensacao(p.dados, 'Não entendi. Toque numa opção ou escreva, por exemplo, "cansado", "normal" ou "descansado".');
  confirmarRegistro({ ...p.dados, sensacao: v || null });
}

/** Mostra o registro completo e pergunta "É isso mesmo?" antes de salvar. */
function confirmarRegistro(dados) {
  const min = dados.latencia;
  const lat = min === 0 ? 'dormiu na hora' : `${min < 60 ? `${min} ${min === 1 ? 'minuto' : 'minutos'}` : D.fmtDur(min)} para pegar no sono`;
  const sens = dados.sensacao ? `acordou ${C.rotuloSensacao(dados.sensacao).toLowerCase()}` : 'sem informar como acordou';
  const m = adicionar('bot', `Confira: ${C.ehCochilo(dados) ? 'cochilo' : 'noite'} de ${D.fmtData(dados.dataDormir)}, ${dados.horaDormir} → ${dados.horaAcordar}, ${lat}, ${sens}. São cerca de ${D.fmtDur(C.efetivo(dados))} de sono. É isso mesmo?`,
    [{ rotulo: 'Salvar', tipo: 'sim' }, { rotulo: 'Corrigir', tipo: 'nao' }]);
  estado.pendente = { tipo: 'acao', acao: 'registrar', dados, latenciaOk: true, msg: m.id };
  salvarHistorico();
}

/** Recebe o horário que faltava ("7", "agora", "às 1") e monta o registro para confirmar. */
function completarNoite(texto) {
  const p = estado.pendente;
  const d = p.dados || {};
  const base = { dia: d.dia, cochilo: !!d.cochilo };
  const faltando = d.duracao ? { duracao: d.duracao, ...base } : p.falta === 'horaAcordar' ? { horaDormir: d.horaDormir, ...base } : { horaAcordar: d.horaAcordar, ...base };
  const r = interpretarNoite(texto, { agora: D.agora().hora, faltando });
  if (!r || r.tipo !== 'registrar') return false;
  marcarUsado(p.msg);
  estado.pendente = null;
  return aplicarComando({ tipo: 'registrar', horaDormir: r.horaDormir, horaAcordar: r.horaAcordar, dia: r.dia, sensacao: r.sensacao, cochilo: !!r.cochilo });
}

/** Resposta ao pedido de apagar tudo: só "Eu confirmo" (exato) apaga; qualquer outra coisa cancela. */
function responderApagarTudo(texto) {
  marcarUsado(estado.pendente.msg);
  estado.pendente = null;
  if (!confirmacaoExata(texto)) return void adicionar('bot', TEXTO_CANCELADO);
  apagarTudo(); // só a conta logada: o servidor aplica o RLS (user_id = auth.uid())
  estado.mensagens = [];
  avisar('limpo');
  adicionar('bot', TEXTO_APAGADO);
}

/* ---------- Processamento ---------- */
async function processar(texto) {
  if (estado.pendente && estado.pendente.tipo === 'apagarTudo') return responderApagarTudo(texto);
  const id = identificarIntencao(texto);
  const n = id.normalizado;
  if (await tratarRespostaConfirmacao(n, false)) return;
  if (estado.pendente && estado.pendente.tipo === 'latencia') return receberLatencia(texto);
  if (estado.pendente && estado.pendente.tipo === 'sensacao') return receberSensacao(texto);
  if (estado.pendente && estado.pendente.tipo === 'completar' && completarNoite(texto)) return;
  if (estado.pendente) marcarUsado(estado.pendente.msg);
  estado.pendente = null;
  const cmd = detectarComando(n, texto);
  if (cmd && aplicarComando(cmd)) return;
  const r = id.ranking;
  if (!r.length) {
    if (id.ehAgradecimento) return void adicionar('bot', 'Por nada! Se precisar, é só perguntar. Bons sonhos!');
    if (id.ehSaudacao) {
      const hh = D.agora().h;
      const s = hh < 12 ? 'Bom dia' : hh < 18 ? 'Boa tarde' : 'Boa noite';
      return void adicionar('bot', `${s}! Sou o Assistente do Sono. Posso consultar seus registros, calcular horários, dar dicas e até registrar sua noite por você. Como posso ajudar?`, exemplos());
    }
    return naoEntendi();
  }
  const alternativas = r.map((x) => x.id);
  if (r.length > 1 && r[0].pontos - r[1].pontos < 1) return perguntarQual(alternativas.slice(0, 3), id.ctx);
  pedirConfirmacao(r[0].id, id.ctx, alternativas);
}

function comDigitando(fn) {
  estado.respondendo = true; avisar('digitando');
  setTimeout(async () => {
    try { await fn(); }
    catch (e) { console.error(e); estado.pendente = null; adicionar('bot', 'Ops, algo deu errado ao processar sua mensagem. Pode tentar de novo?'); }
    finally { estado.respondendo = false; avisar('pronto'); }
  }, LIMITES.ATRASO_DIGITANDO_MS);
}

/** Envio pelo campo de texto. Retorna {ok, motivo}. */
export function enviar(texto) {
  const lim = aplicarLimites(texto);
  if (!lim.ok) return lim;
  adicionar('user', lim.texto);
  comDigitando(() => processar(lim.texto));
  return { ok: true };
}

/** Clique em um botão de uma mensagem do assistente. */
export function clicarBotao(msgId, indice) {
  const m = estado.mensagens.find((x) => x.id === msgId);
  if (!m || m.usado || estado.respondendo || !m.botoes || !m.botoes[indice]) return;
  const b = m.botoes[indice];
  m.usado = true;
  adicionar('user', b.rotulo);
  comDigitando(async () => {
    if (b.tipo === 'sim') await tratarRespostaConfirmacao('sim', true);
    else if (b.tipo === 'nao') await tratarRespostaConfirmacao('nao', true);
    else if (b.tipo === 'exec' && b.valor) {
      if (estado.pendente) { marcarUsado(estado.pendente.msg); estado.pendente = null; }
      const r = await executarAcao(b.valor.acao, b.valor.dados);
      adicionar('bot', r.texto, r.botoes);
    } else if (b.tipo === 'ir') {
      adicionar('bot', 'Abrindo…');
      irPara(String(b.valor || 'dashboard'));
    } else if (b.tipo === 'intencao') {
      const ctx = estado.pendente ? estado.pendente.ctx : {};
      estado.pendente = null;
      adicionar('bot', gerarResposta(b.valor, ctx || {}));
    } else if (b.tipo === 'texto') {
      await processar(b.valor);
    } else if (b.tipo === 'sugestao') {
      estado.pendente = null;
      await processar(b.valor);
    }
  });
}

/* Sugestões agrupadas por tópico do site: ficam atrás de um único botão "Sugestões". */
export const TOPICOS_SUGESTOES = [
  { id: 'registrar', titulo: 'Registrar noite ou cochilo', icone: 'registrar', itens: ['Dormi às 23:00 e acordei às 07:00', 'Hoje, das 05:00 até agora', 'Ontem, das 22:00 às 03:00', 'Cochilei das 14:00 às 14:40', 'Acordei às 09:00 e dormi à 01:00', 'Apagar o último registro'] },
  { id: 'sono', titulo: 'Meu sono', icone: 'estatisticas', itens: ['Quantas horas dormi esta semana?', 'Quanto dormi ontem?', 'Qual o total do mês?', 'Como está minha evolução?', 'Estou dormindo bem?'] },
  { id: 'metas', titulo: 'Metas', icone: 'metas', itens: ['Estou conseguindo atingir minha meta?', 'Mudar minha meta para 8 horas'] },
  { id: 'horarios', titulo: 'Planejar horários', icone: 'planejador', itens: ['Se eu dormir agora e precisar acordar em 6 horas?', 'Que horas devo dormir para acordar às 07:00?'] },
  { id: 'bem', titulo: 'Dormir melhor', icone: 'dicas', itens: ['Como posso dormir melhor?', 'Por que estou acordando cansado?', 'Não consigo dormir, o que faço?'] },
  { id: 'site', titulo: 'Usar o site', icone: 'config', itens: ['O que você sabe fazer?', 'Baixar cópia dos meus dados', 'Apagar todos os meus dados', 'Modo escuro', 'Abrir calendário', 'Abrir estatísticas'] },
];
