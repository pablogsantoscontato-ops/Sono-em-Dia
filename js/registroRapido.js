/* Registro rápido da "última noite": usado no Dashboard e pelo Assistente do Sono.
   Regra simples para pessoas leigas: quem informa só os horários está falando da noite passada.
   - Deitou entre 12:00 e 23:59 → a noite começou ontem.
   - Deitou entre 00:00 e 11:59 → já era madrugada de hoje.
   O dia de acordar é calculado automaticamente. */
import * as D from './datas.js';
import * as C from './calculos.js';
import { metas, registroPorData, salvarRegistro } from './armazenamento.js';
import { icone } from './icones.js';
import { $, $$, aviso, celebrar } from './ui.js';

export function montarNoite(horaDormir, horaAcordar, { sensacao = null, base = D.hojeISO(), dataDormir: dataFixa = null, tipo = 'noite' } = {}) {
  const hd = D.lerHora(horaDormir), ha = D.lerHora(horaAcordar);
  if (hd === null || ha === null) return { ok: false, erros: ['Informe os dois horários (ex.: 23:00 e 07:00).'] };
  const dataDormir = dataFixa || (hd >= 12 * 60 ? D.somarDias(base, -1) : base);
  const dataAcordar = ha > hd ? dataDormir : D.somarDias(dataDormir, 1);
  const cochilo = tipo === 'cochilo';
  const lat = cochilo ? 0 : metas().latencia; // cochilo: sem desconto até a pessoa dizer o tempo
  const r = { tipo: cochilo ? 'cochilo' : 'noite', dataDormir, horaDormir: D.paraHora(hd), dataAcordar, horaAcordar: D.paraHora(ha), latencia: lat, despertares: null, tempoAcordado: null, sensacao, obs: '' };
  return { ok: true, registro: r, efetivo: C.efetivo(r), naCama: C.naCama(r) };
}

/** Já existe registro para a noite passada? */
export function noitePassadaRegistrada(base = D.hojeISO()) {
  if (D.somarDias(base, -1) < D.INAUGURACAO) return true; // não há "noite passada" antes da inauguração
  return !!(registroPorData(D.somarDias(base, -1)) || (registroPorData(base) && D.lerHora(registroPorData(base).horaDormir) < 12 * 60));
}

export function salvarNoite(registro) {
  const r = salvarRegistro(registro);
  if (r.ok) {
    const meta = Math.round(metas().metaHoras * 60);
    if (C.efetivo(r.registro) >= meta) celebrar('Noite salva — você bateu sua meta!');
    else aviso('Noite salva.');
  }
  return r;
}

/** Card do Dashboard. `aoSalvar` re-renderiza a página. */
export function cardRegistroRapido(aoSalvar) {
  const m = metas();
  const sec = document.createElement('section');
  sec.className = 'card rapido entra';
  sec.innerHTML = `
    <div class="rapido-cab">
      <div><h2>Como foi a noite passada?</h2><p class="mini">Leva 10 segundos. Você pode detalhar depois em "Registrar sono".</p></div>
    </div>
    <form class="rapido-form" novalidate>
      <div class="rapido-horas">
        <label class="campo"><span class="rotulo">Fui dormir às</span><input type="time" name="dormir" value="${m.horaDormir}" required></label>
        <span class="rapido-seta" aria-hidden="true">${icone('dir')}</span>
        <label class="campo"><span class="rotulo">Acordei às</span><input type="time" name="acordar" value="${m.horaAcordar}" required></label>
      </div>
      <div class="campo"><span class="rotulo" id="rp-sens">Como você acordou?</span>
        <div class="rapido-sens" role="radiogroup" aria-labelledby="rp-sens">
          ${C.SENSACOES.map((s) => `<button type="button" role="radio" aria-checked="false" data-v="${s.v}"><span class="rs-barra" style="--n:${s.v}"></span>${s.curto}</button>`).join('')}
        </div>
      </div>
      <div class="rapido-rodape">
        <p class="rapido-previa" aria-live="polite"></p>
        <button class="btn btn-primario" type="submit">${icone('check')} Salvar noite</button>
      </div>
    </form>`;
  const f = $('form', sec);
  let sens = null;
  const previa = () => {
    const r = montarNoite(f.dormir.value, f.acordar.value);
    const p = $('.rapido-previa', sec);
    if (!r.ok) { p.textContent = 'Preencha os dois horários.'; return; }
    const meta = Math.round(m.metaHoras * 60);
    const pct = Math.round((r.efetivo / meta) * 100);
    p.innerHTML = `<b>≈ ${D.fmtDur(r.efetivo)}</b> de sono <span class="${pct >= 100 ? 'cl-dentro' : pct >= 85 ? 'cl-abaixo' : 'cl-muito-abaixo'}">(${pct}% da meta)</span><small>Noite de ${D.fmtDataMedia(r.registro.dataDormir)}, descontando ~${m.latencia} min para pegar no sono.</small>`;
  };
  f.addEventListener('input', previa);
  $('.rapido-sens', sec).addEventListener('click', (e) => {
    const b = e.target.closest('[data-v]'); if (!b) return;
    sens = sens === +b.dataset.v ? null : +b.dataset.v;
    $$('[data-v]', sec).forEach((x) => x.setAttribute('aria-checked', +x.dataset.v === sens));
  });
  f.addEventListener('submit', (e) => {
    e.preventDefault();
    const r = montarNoite(f.dormir.value, f.acordar.value, { sensacao: sens });
    if (!r.ok) { aviso(r.erros[0], 'erro'); return; }
    const s = salvarNoite(r.registro);
    if (!s.ok) { aviso(s.erros[0], 'erro'); return; }
    sec.classList.add('rapido-ok');
    sec.innerHTML = `<div class="rapido-feito"><span class="check-anim">${icone('check')}</span><div><h2>Noite registrada</h2><p class="mini">${D.fmtDur(C.efetivo(s.registro))} de sono. Seus números já foram atualizados.</p></div></div>`;
    setTimeout(aoSalvar, 1400);
  });
  previa();
  return sec;
}
