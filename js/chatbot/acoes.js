/* ==========================================================
   Ações do Assistente do Sono: além de responder, ele faz coisas.
   Cada comando é detectado por padrões simples na mensagem normalizada.
   Ações que mudam dados pedem confirmação; as que só mudam a tela
   (navegar, tema, nome) são feitas na hora e podem ser desfeitas.
   ========================================================== */
import * as D from '../datas.js';
import * as C from '../calculos.js';
import { metas, salvarMetas, registros, registroPorData, registrosDoDia, sobreposto, excluirRegistro, salvarRegistro, prefs, salvarPrefs } from '../armazenamento.js';
import { montarNoite } from '../registroRapido.js';
import { interpretarNoite, dataDaNoite } from './interpretarNoite.js';
import { pedeApagarTudo, PERGUNTA_APAGAR_TUDO } from './apagarTudo.js';

export const PAGINAS_CHAT = [
  { id: 'dashboard', nome: 'Dashboard', termos: ['dashboard', 'inicio', 'painel', 'pagina inicial', 'home'] },
  { id: 'registrar', nome: 'Registrar sono', termos: ['registrar', 'registro', 'formulario', 'historico'] },
  { id: 'estatisticas', nome: 'Estatísticas', termos: ['estatistica', 'grafico', 'numeros'] },
  { id: 'calendario', nome: 'Calendário', termos: ['calendario', 'mes'] },
  { id: 'metas', nome: 'Metas e progresso', termos: ['meta', 'progresso', 'sequencia'] },
  { id: 'planejador', nome: 'Planejador de Sono', termos: ['planejador', 'calculadora', 'planejar'] },
  { id: 'perguntas', nome: 'Perguntas (FAQ)', termos: ['faq', 'pergunta', 'duvida'] },
  { id: 'dicas', nome: 'Dicas', termos: ['dica'] },
  { id: 'ajuda', nome: 'Ajuda', termos: ['ajuda', 'tutorial', 'manual'] },
  { id: 'sobre', nome: 'Sobre', termos: ['sobre', 'credito'] },
  { id: 'config', nome: 'Configurações', termos: ['config', 'ajuste', 'preferencia', 'backup', 'copia'] },
];

/** Detecta um comando. Retorna null se a mensagem for uma pergunta comum. */
export function detectarComando(n, original) {
  // Apagar todos os dados da conta: só depois de a pessoa digitar "Eu confirmo" (motor.js)
  if (pedeApagarTudo(n)) return { tipo: 'apagarTudo' };
  // Registrar noite: horários em qualquer ordem, com ou sem "h"/":" (ex.: 05 às 09 hoje; acordei 9 dormi 1)
  const noite = interpretarNoite(original, { agora: D.agora().hora });
  if (noite) {
    if (noite.tipo === 'invalido') return { tipo: 'erro', texto: 'Algum horário ficou inválido. Tente assim: "Dormi às 23:00 e acordei às 07:00".' };
    if (noite.tipo === 'registrar') return { tipo: 'registrar', horaDormir: noite.horaDormir, horaAcordar: noite.horaAcordar, dia: noite.dia, sensacao: noite.sensacao, cochilo: !!noite.cochilo };
    if (noite.semHorario) return { tipo: 'pedirHorarios', cochilo: true };
    return { ...noite, falta: noite.tipo, tipo: 'completarNoite' };
  }
  // Registrar sem horários
  if (/^(?:quero |queria |vou |pode |preciso )?(?:registrar|anotar|salvar|lancar|adicionar)\s*(?:a |o |minha |meu |uma |um )?(?:cochilo|soneca|sesta)/.test(n)) return { tipo: 'pedirHorarios', cochilo: true };
  if (/^(?:quero |queria |vou |pode |preciso )?(?:registrar|anotar|salvar|lancar|adicionar)\s*(?:a |minha |uma )?(?:noite|sono|registro)/.test(n) || /^(?:registrar|anotar) (?:a )?(?:noite )?(?:de )?ontem/.test(n)) {
    return { tipo: 'pedirHorarios' };
  }

  // Mudar meta
  const mMeta = /(?:meta|objetivo)\D{0,22}?(\d{1,2})(?:\s*(?:h|horas?)\s*(?:e\s*)?(\d{1,2}|meia)?\s*(?:min|minutos)?)?/.exec(n);
  if (mMeta && /(mudar|mude|muda|alterar|altere|altera|trocar|troca|definir|defina|colocar|coloca|ajustar|ajusta|quero|minha meta e|meta para|meta pra|meta de|aumentar|diminuir|reduzir)/.test(n) && !/\?/.test(original)) {
    const h = +mMeta[1];
    const extra = mMeta[2] === 'meia' ? 30 : +(mMeta[2] || 0);
    const total = h + extra / 60;
    if (!(total >= 3 && total <= 14)) return { tipo: 'erro', texto: 'A meta precisa ficar entre 3 e 14 horas por noite.' };
    return { tipo: 'meta', horas: Math.round(total * 4) / 4 };
  }

  // Apagar último registro
  if (/(apagar|apaga|apague|excluir|exclui|exclua|deletar|deleta|remover|remove|remova)\s*(?:o |a |meu |minha )?(ultimo registro|ultima noite|ultimo|registro de ontem|noite de ontem)/.test(n)) {
    return { tipo: 'apagarUltimo' };
  }

  // Backup / planilha
  if (/(exportar|exporta|baixar|baixa|salvar|gerar|fazer|faz|quero)\s*(?:uma |um |a |o |os |meus |minha |minhas )?(copia|backup|planilha|csv|excel|dados|meus dados|registros)/.test(n) && !/importar|restaurar/.test(n)) {
    return { tipo: 'exportar', planilha: /planilha|csv|excel/.test(n) };
  }
  if (/(importar|restaurar|recuperar)\s*(?:uma |um |a |o |meus )?(copia|backup|dados)/.test(n)) return { tipo: 'ir', pagina: 'config', ancora: 'sec-backup', texto: 'Para restaurar uma cópia, abra Configurações → "Cópia de segurança" e escolha (ou arraste) o arquivo .json. Abrindo para você…' };

  // Tema
  const mTema = /(?:modo|tema|fundo)\s*(escuro|claro|noturno|branco|preto)/.exec(n) || /(escurecer|clarear|escurece|clareia)/.exec(n);
  if (mTema && !/\?/.test(original)) {
    const t = /escur|noturno|preto/.test(mTema[1]) ? 'escuro' : 'claro';
    return { tipo: 'tema', tema: t };
  }

  // Nome
  const mNome = /(?:me chame de|me chama de|pode me chamar de|meu nome e|meu nome é)\s+([\p{L}][\p{L}'-]{0,29})/iu.exec(original.normalize('NFC'));
  if (mNome) return { tipo: 'nome', nome: mNome[1][0].toUpperCase() + mNome[1].slice(1) };

  // Navegar
  const mIr = /^(?:abrir|abre|abra|ir para|ir pra|ir ao|ir a|vai para|vai pra|va para|va pra|me leva (?:para|pra|ao|a)|mostrar|mostra|mostre|quero ver|ver|acessar|acessa)\s+(?:o |a |os |as |meu |minha |meus |minhas |pagina (?:de |do |da |dos |das )?|tela (?:de |do |da )?)*(.+)$/.exec(n);
  if (mIr) {
    const alvo = mIr[1];
    const p = PAGINAS_CHAT.find((pg) => pg.termos.some((t) => alvo.startsWith(t) || alvo.includes(t)));
    if (p) return { tipo: 'ir', pagina: p.id, texto: `Abrindo ${p.nome}…` };
  }

  // O que você faz?
  if (/o que (?:voce|vc) (?:faz|sabe fazer|pode fazer|consegue)|quais (?:sao )?(?:os )?comandos|como (?:voce|vc) (?:funciona|pode me ajudar)|^ajuda$|^menu$/.test(n)) return { tipo: 'capacidades' };
  return null;
}

/** Prepara a mensagem de confirmação (ou executa direto). */
export function prepararComando(cmd) {
  const h = (min) => D.fmtDur(min);
  switch (cmd.tipo) {
    case 'erro': return { texto: cmd.texto };
    case 'completarNoite': {
      const falta = cmd.falta === 'faltaDormir' ? 'horaDormir' : 'horaAcordar';
      const pergunta = cmd.falta === 'faltaDormir'
        ? `Entendi que você acordou${cmd.cochilo ? ' do cochilo' : ''} às ${cmd.horaAcordar}. E que horas ${cmd.cochilo ? 'começou o cochilo' : 'foi dormir'}?`
        : cmd.duracao ? `Entendi ${h(cmd.duracao)} de sono. Que horas você acordou?`
          : `Entendi que você ${cmd.cochilo ? 'começou o cochilo' : 'foi dormir'} às ${cmd.horaDormir}. E que horas acordou?`;
      return { texto: pergunta + ' Pode mandar só o horário, como "07:00" ou "agora".', completar: { falta, dados: cmd }, botoes: [{ rotulo: 'Cancelar', tipo: 'nao' }] };
    }
    case 'pedirHorarios': if (cmd.cochilo) return {
      texto: 'Claro! Me diga quando foi o cochilo, por exemplo: "Cochilei das 14:00 às 14:40" ou "Ontem, cochilo das 13:00 às 14:00".',
      botoes: [{ rotulo: 'Abrir formulário', tipo: 'ir', valor: 'registrar?novo=1&tipo=cochilo' }],
    };
    return {
      texto: 'Claro! Me diga os horários, por exemplo: "Dormi às 23:00 e acordei às 07:00", "Ontem, das 22:00 às 03:00" ou "Hoje, das 05:00 até agora". Se quiser, diga também como acordou ("acordei cansado"). Ou use o formulário completo.',
      botoes: [{ rotulo: 'Abrir formulário', tipo: 'ir', valor: 'registrar?novo=1' }],
    };
    case 'registrar': {
      const ag = D.agora();
      const dataDormir = cmd.dataDormir || dataDaNoite({ dia: cmd.dia, horaDormir: cmd.horaDormir, hoje: ag.data, agora: ag.hora });
      const coch = !!cmd.cochilo;
      const r = montarNoite(cmd.horaDormir, cmd.horaAcordar, { sensacao: cmd.sensacao, dataDormir, tipo: coch ? 'cochilo' : 'noite' });
      if (!r.ok) return { texto: r.erros[0] };
      const trocar = { rotulo: coch ? 'É uma noite' : 'É um cochilo', tipo: 'texto', valor: coch ? 'É uma noite' : 'É um cochilo' };
      const dup = coch ? null : registroPorData(r.registro.dataDormir); // cada dia tem uma noite; cochilos à vontade
      const cruza = sobreposto(r.registro, dup && dup.id);
      if (cruza) return { texto: `Esse horário cruza com ${C.ehCochilo(cruza) ? 'o cochilo' : 'a noite'} de ${D.fmtData(cruza.dataDormir)} (${cruza.horaDormir} → ${cruza.horaAcordar}). Confira e me mande de novo.` };
      if (dup) r.registro.id = dup.id;
      const meta = Math.round(metas().metaHoras * 60);
      const sens = cmd.sensacao ? `, acordou ${C.rotuloSensacao(cmd.sensacao).toLowerCase()}` : '';
      const quando = `${r.registro.horaDormir} às ${r.registro.horaAcordar}${r.registro.dataAcordar !== r.registro.dataDormir ? ` (${D.fmtDataCurta(r.registro.dataAcordar)})` : ''}`;
      if (coch) {
        const outros = registrosDoDia(r.registro.dataDormir);
        const totalDia = outros.reduce((a, x) => a + C.efetivo(x), 0) + r.efetivo;
        const txt = `Entendi assim: cochilo de ${D.fmtData(r.registro.dataDormir)}, das ${quando}${sens}. São cerca de ${h(r.efetivo)} de sono${outros.length ? `, ${h(totalDia)} no dia somando com o que já está registrado` : ''} (${Math.round((totalDia / meta) * 100)}% da sua meta). É isso mesmo? Se sim, eu salvo.`;
        return { texto: txt, confirmar: { acao: 'registrar', dados: r.registro }, rotuloSim: 'Salvar', rotuloNao: 'Cancelar', extras: [trocar] };
      }
      const pct = Math.round((r.efetivo / meta) * 100);
      const txt = `${dup ? `Já existe a noite de ${D.fmtData(r.registro.dataDormir)} (${dup.horaDormir} → ${dup.horaAcordar}). Quer trocar pela nova? Se foi um cochilo, toque em "É um cochilo". Nova noite: ` : `Entendi assim: noite de ${D.fmtData(r.registro.dataDormir)}, `}deitou às ${r.registro.horaDormir} e acordou às ${r.registro.horaAcordar}${r.registro.dataAcordar !== r.registro.dataDormir ? ` (${D.fmtDataCurta(r.registro.dataAcordar)})` : ''}${sens}. São cerca de ${h(r.efetivo)} de sono (${pct}% da sua meta).${dup ? '' : ' É isso mesmo? Se sim, eu salvo.'}`;
      return { texto: txt, confirmar: { acao: 'registrar', dados: r.registro }, rotuloSim: dup ? 'Substituir' : 'Salvar', rotuloNao: 'Cancelar', extras: [trocar] };
    }
    case 'meta': {
      const atual = metas().metaHoras;
      if (atual === cmd.horas) return { texto: `Sua meta já é de ${h(Math.round(atual * 60))} por noite.` };
      return { texto: `Vou mudar sua meta de ${h(Math.round(atual * 60))} para ${h(Math.round(cmd.horas * 60))} por noite. Confirma?`, confirmar: { acao: 'meta', dados: { horas: cmd.horas } }, rotuloSim: 'Mudar meta', rotuloNao: 'Cancelar' };
    }
    case 'apagarUltimo': {
      const lista = registros();
      if (!lista.length) return { texto: 'Você ainda não tem noites registradas, então não há nada para apagar.' };
      const u = lista[lista.length - 1];
      return { texto: `O último registro é ${C.ehCochilo(u) ? 'o cochilo' : 'a noite'} de ${D.fmtData(u.dataDormir)} (${u.horaDormir} → ${u.horaAcordar}, ${h(C.efetivo(u))} de sono). Quer mesmo apagar?`, confirmar: { acao: 'apagar', dados: { id: u.id } }, rotuloSim: 'Apagar', rotuloNao: 'Manter' };
    }
    case 'exportar':
      if (cmd.planilha && !registros().length) return { texto: 'Ainda não há noites registradas para montar a planilha.' };
      return {
        texto: cmd.planilha ? 'Posso baixar uma planilha com todas as suas noites (abre no Excel ou no Google Planilhas).' : 'Posso baixar uma cópia de segurança com todos os seus dados (noites, metas, preferências, dicas e esta conversa). Guarde o arquivo para restaurar depois ou em outro aparelho.',
        confirmar: { acao: cmd.planilha ? 'csv' : 'backup', dados: {} }, rotuloSim: 'Baixar', rotuloNao: 'Agora não',
      };
    case 'tema':
      salvarPrefs({ tema: cmd.tema });
      return { texto: `Pronto, ativei o modo ${cmd.tema}.`, botoes: [{ rotulo: cmd.tema === 'escuro' ? 'Voltar ao claro' : 'Voltar ao escuro', tipo: 'exec', valor: { acao: 'tema', dados: { tema: cmd.tema === 'escuro' ? 'claro' : 'escuro' } } }] };
    case 'nome': {
      const antes = prefs().nome;
      salvarPrefs({ nome: cmd.nome });
      return { texto: `Prazer, ${cmd.nome}! Vou te chamar assim daqui pra frente.`, botoes: antes ? [{ rotulo: 'Desfazer', tipo: 'exec', valor: { acao: 'nome', dados: { nome: antes } } }] : [] };
    }
    case 'ir': return { texto: cmd.texto, navegar: cmd.pagina, ancora: cmd.ancora };
    case 'apagarTudo': return { texto: PERGUNTA_APAGAR_TUDO, confirmarFrase: true, botoes: [{ rotulo: 'Cancelar', tipo: 'nao' }] };
    case 'capacidades': return {
      texto: 'Eu respondo perguntas sobre o seu sono e também faço coisas por você. Por exemplo: registrar uma noite ("Dormi às 23:00 e acordei às 07:00") ou um cochilo ("Cochilei das 14:00 às 14:40"), mudar sua meta ("Mudar minha meta para 7h30"), apagar o último registro ou todos os seus dados, baixar uma cópia dos seus dados, trocar o tema ("modo escuro") e abrir páginas ("abrir calendário").',
      botoes: [{ rotulo: 'Ver sugestões', tipo: 'sugestoes' }],
    };
    default: return null;
  }
}

/** Executa uma ação confirmada. Retorna {texto, botoes?}. */
export async function executarAcao(acao, dados) {
  switch (acao) {
    case 'registrar': {
      const anterior = dados.id ? registros().find((x) => x.id === dados.id) : null;
      const r = salvarRegistro(dados);
      if (!r.ok) return { texto: 'Não consegui salvar: ' + r.erros[0] };
      const meta = Math.round(metas().metaHoras * 60);
      const coch = C.ehCochilo(r.registro);
      // Meta é do dia: noite + cochilos.
      const dia = C.dias().find((d) => d.dataDormir === r.registro.dataDormir);
      const ef = dia ? C.efetivo(dia) : C.efetivo(r.registro);
      if (ef >= meta) import('../ui.js').then((u) => u.celebrar()).catch(() => {});
      const noDia = coch ? ` No dia, ${D.fmtDur(ef)} de sono.` : '';
      return {
        texto: `${r.editado ? 'Registro atualizado' : coch ? 'Cochilo salvo' : 'Noite salva'}!${noDia} ${ef >= meta ? 'Você bateu sua meta.' : `Faltaram ${D.fmtDur(meta - ef)} para a meta.`}`,
        botoes: [anterior
          ? { rotulo: 'Desfazer', tipo: 'exec', valor: { acao: 'restaurar', dados: anterior } }
          : { rotulo: 'Desfazer', tipo: 'exec', valor: { acao: 'apagar', dados: { id: r.registro.id, silencioso: true } } },
        { rotulo: 'Ver no Dashboard', tipo: 'ir', valor: 'dashboard' }],
      };
    }
    case 'apagar': {
      const reg = registros().find((x) => x.id === dados.id);
      if (!reg) return { texto: 'Esse registro já não existe.' };
      excluirRegistro(dados.id);
      if (dados.silencioso) return { texto: 'Desfeito. O registro foi removido.' };
      return { texto: `Apaguei ${C.ehCochilo(reg) ? 'o cochilo' : 'a noite'} de ${D.fmtData(reg.dataDormir)}.`, botoes: [{ rotulo: 'Desfazer', tipo: 'exec', valor: { acao: 'restaurar', dados: reg } }] };
    }
    case 'restaurar': {
      const r = salvarRegistro(dados);
      return { texto: r.ok ? `Pronto, ${C.ehCochilo(dados) ? 'o cochilo' : 'a noite'} de ${D.fmtData(dados.dataDormir)} voltou.` : 'Não consegui restaurar: ' + r.erros[0] };
    }
    case 'meta': {
      const atual = metas();
      const r = salvarMetas({ ...atual, metaHoras: dados.horas });
      if (!r.ok) return { texto: r.erro };
      return { texto: `Meta atualizada para ${D.fmtDur(Math.round(dados.horas * 60))} por noite. Os gráficos e o calendário já usam o novo valor.`, botoes: [{ rotulo: 'Desfazer', tipo: 'exec', valor: { acao: 'meta', dados: { horas: atual.metaHoras } } }] };
    }
    case 'backup': {
      const { baixarBackup } = await import('../backup.js');
      return { texto: `Baixei o arquivo ${baixarBackup()}. Para restaurar, vá em Configurações → Cópia de segurança.` };
    }
    case 'csv': {
      const { baixarCSV } = await import('../backup.js');
      return { texto: `Baixei a planilha ${baixarCSV()}.` };
    }
    case 'tema': salvarPrefs({ tema: dados.tema }); return { texto: `Voltei para o modo ${dados.tema}.` };
    case 'nome': salvarPrefs({ nome: dados.nome }); return { texto: `Certo, voltei a te chamar de ${dados.nome}.` };
    default: return { texto: 'Não reconheci essa ação.' };
  }
}
