/* Indicador de sincronização: mostra se as alterações já estão salvas na conta. */
import { aoMudarSync } from '../servicos/sincronizacao.js';
import { icone } from '../icones.js';

const hora = (d) => d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

function texto(e) {
  if (e.fase === 'offline') return { ic: 'nuvemOff', cls: 'off', curto: 'Sem internet', longo: e.pendentes ? `Sem internet. ${e.pendentes} ${e.pendentes === 1 ? 'alteração guardada' : 'alterações guardadas'} neste aparelho; enviaremos quando a conexão voltar.` : 'Sem internet. Suas noites aparecem normalmente; novas alterações serão enviadas quando a conexão voltar.' };
  if (e.fase === 'pendente') return { ic: 'sync', cls: 'pend', curto: 'Tentando salvar', longo: `${e.pendentes} ${e.pendentes === 1 ? 'alteração aguardando' : 'alterações aguardando'} o servidor. Nova tentativa automática.` };
  if (e.fase === 'salvando') return { ic: 'sync', cls: 'salv', curto: 'Salvando…', longo: 'Salvando suas alterações na conta.' };
  return { ic: 'nuvem', cls: 'ok', curto: e.ultimaSync ? `Salvo às ${hora(e.ultimaSync)}` : 'Tudo salvo', longo: e.ultimaSync ? `Tudo salvo na sua conta (não no navegador) às ${hora(e.ultimaSync)}.` : 'Seus dados estão salvos na sua conta, não no navegador.' };
}

/** Liga um elemento ao estado da sincronização. */
export function montarStatusSync(el, { compacto = false } = {}) {
  return aoMudarSync((e) => {
    const t = texto(e);
    el.className = `sync sync-${t.cls}${compacto ? ' sync-compacto' : ''}`;
    el.title = t.longo;
    el.innerHTML = `${icone(t.ic)}${compacto ? '' : `<span aria-hidden="true">${t.curto}</span>`}<span class="sr-only">${t.longo}</span>`;
  });
}
