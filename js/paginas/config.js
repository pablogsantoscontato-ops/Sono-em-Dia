/* Configurações: metas, preferências, registros, backup e limpeza. */
import * as D from '../datas.js';
import * as A from '../armazenamento.js';
import { icone } from '../icones.js';
import { $, esc, aviso, confirmar, botaoAjuda } from '../ui.js';
import { formMetasHTML, ligarFormMetas } from './metas.js';
import * as B from '../backup.js';
import * as Auth from '../servicos/auth.js';
import { montarStatusSync } from '../componentes/statusSync.js';

/** Gera noites fictícias claramente marcadas como demonstração. */
export function diasDisponiveisDemo() { return Math.max(0, D.diferencaDias(D.INAUGURACAO, D.hojeISO())); }
export function gerarDemo(qtd) {
  const hoje = D.hojeISO();
  qtd = Math.min(qtd, diasDisponiveisDemo());
  const lista = [];
  let semente = 42;
  const rnd = () => { semente = (semente * 1103515245 + 12345) % 2147483648; return semente / 2147483648; };
  for (let i = qtd; i >= 1; i--) {
    const data = D.somarDias(hoje, -i);
    const fds = [5, 6].includes(D.diaSemana(data));
    const deitar = Math.min(23 * 60 + 55, 22 * 60 + 30 + Math.round((rnd() - 0.4) * 110) + (fds ? 40 : 0));
    const dur = Math.round(6.7 * 60 + rnd() * 140 + (fds ? 40 : 0));
    const ini = { data, hora: D.paraHora(deitar) };
    const fim = D.somarMinutos(data, ini.hora, dur);
    const lat = Math.round(5 + rnd() * 30);
    const desp = Math.floor(rnd() * 3);
    lista.push({
      dataDormir: data, horaDormir: ini.hora, dataAcordar: fim.data, horaAcordar: fim.hora,
      latencia: lat, despertares: desp, tempoAcordado: desp * Math.round(rnd() * 12), sensacao: Math.min(5, Math.max(1, Math.round(1.5 + (dur - 360) / 60 + rnd()))),
      obs: '', demo: true,
    });
  }
  return lista;
}

let pararSync = null;
export function desmontar() { if (pararSync) { pararSync(); pararSync = null; } }

export function montar(el, params = {}) {
  const p = A.prefs();
  const u = A.usuarioAtual() || {};
  const render = () => window.dispatchEvent(new HashChangeEvent('hashchange'));
  const regs = A.registros();

  el.innerHTML = `
  <div class="cab-pagina entra">
    <div><div class="cab-titulo"><h1>Configurações</h1>${botaoAjuda('backup')}</div>
    <p class="sub">Sua conta, metas, preferências e cópias dos seus dados.</p></div>
  </div>
  <div class="grade grade-config">
    <section class="card entra" id="sec-conta">
      <div class="card-cab"><h2>${icone('usuario')} Sua conta</h2><span id="c-sync"></span></div>
      <div class="conta-id"><span class="avatar avatar-g">${esc(((p.nome || u.email || '?')[0] || '?').toUpperCase())}</span>
        <div><b>${esc(p.nome || 'Sem nome definido')}</b><small>${esc(u.email || '')}</small></div></div>
      <div class="campo"><label for="c-nome">Como quer ser chamado</label><input id="c-nome" maxlength="40" value="${esc(p.nome)}" autocomplete="given-name"><p class="campo-dica">Aparece na saudação do Início.</p></div>
      <details class="conta-det">
        <summary>${icone('cadeado')} Alterar senha</summary>
        <form id="f-senha" class="conta-form" novalidate>
          <div class="campo"><label for="c-s1">Nova senha</label><input id="c-s1" type="password" autocomplete="new-password" maxlength="72" aria-describedby="c-s1-dica"><p class="campo-dica" id="c-s1-dica">Pelo menos 8 caracteres, com letras e números.</p></div>
          <div class="campo"><label for="c-s2">Repita a nova senha</label><input id="c-s2" type="password" autocomplete="new-password" maxlength="72"></div>
          <p class="erro-txt" role="alert" hidden></p>
          <button class="btn btn-sec btn-peq" type="submit">Salvar nova senha</button>
        </form>
      </details>
      <details class="conta-det">
        <summary>${icone('email')} Alterar e-mail</summary>
        <form id="f-email" class="conta-form" novalidate>
          <div class="campo"><label for="c-email">Novo e-mail</label><input id="c-email" type="email" autocomplete="email" spellcheck="false" autocapitalize="off"><p class="campo-dica">Enviaremos um link de confirmação. A troca só vale depois que você confirmar.</p></div>
          <p class="erro-txt" role="alert" hidden></p>
          <button class="btn btn-sec btn-peq" type="submit">Enviar confirmação</button>
        </form>
      </details>
      <button type="button" class="btn btn-fantasma" id="c-sair">${icone('sair')} Sair da conta</button>
    </section>

    <section class="card entra">
      <div class="card-cab"><h2>${icone('metas')} Metas</h2></div>
      ${formMetasHTML(A.metas())}
    </section>

    <section class="card entra">
      <div class="card-cab"><h2>${icone('usuario')} Preferências</h2></div>
      <div class="alternar"><div><b>Tema</b><small>Vale para este aparelho</small></div>
        <div class="segmentos" id="c-tema">${[['escuro', 'Escuro'], ['claro', 'Claro'], ['sistema', 'Sistema']].map(([v, r]) => `<button type="button" data-v="${v}" aria-pressed="${p.tema === v}" class="${p.tema === v ? 'ativo' : ''}">${r}</button>`).join('')}</div></div>
      <div class="alternar"><div><b>Animações</b><small>Reduza ou desative os movimentos do site</small></div>
        <div class="segmentos" id="c-anim">${[['normais', 'Normais'], ['reduzidas', 'Reduzidas'], ['desligadas', 'Desligadas']].map(([v, r]) => `<button type="button" data-v="${v}" aria-pressed="${p.animacoes === v}" class="${p.animacoes === v ? 'ativo' : ''}">${r}</button>`).join('')}</div></div>
      <div class="alternar"><div><b>Assistente flutuante</b><small>Mostra o mascote no canto das páginas</small></div>
        <label class="interruptor"><input type="checkbox" id="c-mascote" ${p.mascote ? 'checked' : ''} aria-label="Mostrar assistente flutuante"><span></span></label></div>
      <div class="alternar"><div><b>Apresentação</b><small>Rever a tela de boas-vindas e ajustar a meta</small></div>
        <button type="button" class="btn btn-sec btn-peq" id="c-bv">Abrir</button></div>
    </section>

    <section class="card entra">
      <div class="card-cab"><h2>${icone('livro')} Registros</h2><span class="pilula">${regs.length} ${regs.length === 1 ? 'noite' : 'noites'}</span></div>
      <p class="mini">${regs.length ? `De ${D.fmtData(regs[0].dataDormir)} a ${D.fmtData(regs[regs.length - 1].dataDormir)}.` : 'Nenhum registro ainda.'} ${A.temDemonstracao() ? `<b>${regs.filter((r) => r.demo).length}</b> são de demonstração.` : ''}</p>
      <div class="botoes-col">
        <a class="btn btn-sec" href="#registrar">${icone('editar')} Gerenciar registros (editar e excluir)</a>
        ${A.temDemonstracao()
          ? `<button class="btn btn-sec" id="demo-rem">${icone('lixo')} Remover dados de demonstração</button>`
          : diasDisponiveisDemo() ? `<div class="linha-btn"><button class="btn btn-sec" id="demo-60">${icone('brilho')} Carregar demonstração (${Math.min(60, diasDisponiveisDemo())} ${Math.min(60, diasDisponiveisDemo()) === 1 ? 'noite' : 'noites'})</button></div>`
          : `<p class="mini">A demonstração usa noites desde a inauguração do site (${D.INAUGURACAO_BR}) e fica disponível a partir de amanhã.</p>`}
      </div>
    </section>

    <section class="card entra" id="sec-backup">
      <div class="card-cab"><h2>${icone('dados')} Cópia de segurança</h2></div>
      <p class="mini">Seus dados já ficam salvos na sua conta. Se quiser um arquivo próprio, baixe uma cópia com noites, metas, preferências, dicas em prática e a conversa com o assistente.</p>
      <div class="botoes-col">
        <button class="btn btn-primario" id="exportar">${icone('download')} Baixar cópia dos meus dados</button>
        <button class="btn btn-sec" id="exportar-csv">${icone('estatisticas')} Baixar planilha (Excel / Google Planilhas)</button>
      </div>
      <label class="zona-arquivo" id="zona-arq" for="importar-arq">
        ${icone('upload')}
        <span><b>Restaurar uma cópia</b><small>Arraste aqui o arquivo .json (cópia) ou .csv (planilha), ou clique para escolher. Antes de mudar qualquer coisa, o site mostra o que tem no arquivo.</small></span>
      </label>
      <input type="file" id="importar-arq" accept="application/json,.json,text/csv,.csv" class="sr">
      <div id="relatorio" aria-live="polite"></div>
    </section>

    <section class="card entra zona-perigo">
      <div class="card-cab"><h2>${icone('alerta')} Limpeza dos dados</h2></div>
      <p class="mini">Apaga da sua conta as noites registradas, metas, nome, dicas em prática e a conversa com o assistente. A conta continua existindo. Não pode ser desfeito: baixe uma cópia antes, se quiser guardar.</p>
      <button class="btn btn-perigo" id="apagar">${icone('lixo')} Apagar todos os dados</button>
      <p class="mini">Excluir a conta remove também o e-mail e a senha. Para usar o Sono em Dia de novo, será preciso criar outra conta.</p>
      <button class="btn btn-perigo" id="excluir-conta">${icone('lixo')} Excluir minha conta</button>
    </section>

    <section class="card entra">
      <div class="card-cab"><h2>${icone('sobre')} Como o sistema funciona</h2></div>
      <ul class="info-lista">
        <li><b>Seus dados ficam salvos na sua conta, não no navegador.</b> Ficam num banco de dados protegido: só você consegue ler e alterar suas noites. Limpar o navegador ou trocar de aparelho não apaga nada.</li>
        <li>Cada alteração aparece na hora e é enviada em seguida. O indicador de nuvem mostra quando tudo foi salvo.</li>
        <li>Sem internet, as alterações esperam neste aparelho só até a conexão voltar, e aí vão para a sua conta.</li>
        <li>Para abrir mais rápido, o site guarda uma cópia temporária das noites e baixa da conta só o que mudou. A cópia é apagada quando você sai da conta. O original fica sempre na conta.</li>
        <li>Tema e animações seguem a sua conta em qualquer aparelho.</li>
        <li>Cálculos de data tratam anos bissextos e noites que passam da meia-noite.</li>
        <li>Os gráficos agrupam por dia, semana, mês ou ano conforme o período, sem alterar seus registros.</li>
      </ul>
    </section>
  </div>`;

  ligarFormMetas(el, render);

  /* ---------- Conta ---------- */
  pararSync = montarStatusSync($('#c-sync', el));
  if (params.secao === 'conta') setTimeout(() => $('#sec-conta', el)?.scrollIntoView({ block: 'start' }), 60);
  $('#c-sair', el).addEventListener('click', async () => (await import('../app.js')).sairDaConta());
  const erroForm = (f, msg) => { const e = $('.erro-txt', f); e.textContent = msg; e.hidden = !msg; };
  $('#f-senha', el).addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target, s1 = $('#c-s1', f).value, s2 = $('#c-s2', f).value;
    const prob = Auth.validarSenha(s1);
    if (prob) return erroForm(f, prob);
    if (s1 !== s2) return erroForm(f, 'As duas senhas estão diferentes.');
    erroForm(f, ''); const b = f.querySelector('button'); b.disabled = true;
    const r = await Auth.definirSenha(s1);
    b.disabled = false;
    if (!r.ok) return erroForm(f, r.erro);
    f.reset(); f.closest('details').open = false; aviso('Senha alterada.');
  });
  $('#f-email', el).addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target, novo = $('#c-email', f).value.trim();
    if (!Auth.emailValido(novo)) return erroForm(f, 'Informe um e-mail válido, como nome@exemplo.com.');
    if (novo.toLowerCase() === (u.email || '').toLowerCase()) return erroForm(f, 'Este já é o e-mail da sua conta.');
    erroForm(f, ''); const b = f.querySelector('button'); b.disabled = true;
    const r = await Auth.trocarEmail(novo);
    b.disabled = false;
    if (!r.ok) return erroForm(f, r.erro);
    f.reset(); f.closest('details').open = false; aviso('Enviamos um link de confirmação para o novo e-mail.', 'info', 5000);
  });

  $('#c-bv', el).addEventListener('click', async () => (await import('../boasVindas.js')).abrirBoasVindas());
  $('#c-nome', el).addEventListener('change', (e) => { A.salvarPrefs({ nome: e.target.value.trim() }); aviso('Nome salvo.'); });
  const seg = (id, chave, msg) => $(id, el).addEventListener('click', (e) => {
    const b = e.target.closest('[data-v]'); if (!b) return;
    $(id, el).querySelectorAll('[data-v]').forEach((x) => { x.classList.toggle('ativo', x === b); x.setAttribute('aria-pressed', x === b); });
    A.salvarPrefs({ [chave]: b.dataset.v }); aviso(msg);
  });
  seg('#c-tema', 'tema', 'Tema atualizado.');
  seg('#c-anim', 'animacoes', 'Preferência de animações salva.');
  $('#c-mascote', el).addEventListener('change', (e) => { A.salvarPrefs({ mascote: e.target.checked }); aviso(e.target.checked ? 'Assistente flutuante ativado.' : 'Assistente flutuante oculto.'); });

  $('#demo-60', el)?.addEventListener('click', () => { const n = A.adicionarVarios(gerarDemo(60)); aviso(`${n} ${n === 1 ? 'noite' : 'noites'} de demonstração ${n === 1 ? 'carregada' : 'carregadas'}.`); render(); });
  $('#demo-rem', el)?.addEventListener('click', async () => {
    if (!(await confirmar({ titulo: 'Remover demonstração?', texto: 'Apenas os registros marcados como demonstração serão apagados.', ok: 'Remover', perigo: true }))) return;
    const n = A.removerDemonstracao(); aviso(`${n} registros de demonstração removidos.`); render();
  });

  $('#exportar', el).addEventListener('click', () => { const n = B.baixarBackup(); aviso(`Cópia baixada: ${n}`); });
  $('#exportar-csv', el).addEventListener('click', () => {
    if (!A.registros().length) { aviso('Ainda não há noites registradas para a planilha.', 'info'); return; }
    const n = B.baixarCSV(); aviso(`Planilha baixada: ${n}`);
  });

  const rel = $('#relatorio', el), zona = $('#zona-arq', el);
  async function processarArquivo(arq) {
    rel.innerHTML = '<p class="mini">Lendo arquivo…</p>';
    const r = await B.lerArquivo(arq);
    if (!r.ok) { rel.innerHTML = `<div class="erros" style="margin-top:12px">${esc(r.erro)}</div>`; return; }
    const an = r.analise;
    const d = B.detalharImportacao(an);
    const pl = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;
    const quando = an.exportadoEm && !Number.isNaN(Date.parse(an.exportadoEm)) ? new Date(an.exportadoEm).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : null;
    const extras = [];
    if (an.metas) extras.push(`Metas: ${D.fmtDur(Math.round(Number(an.metas.metaHoras) * 60))} por noite, deitar ${esc(String(an.metas.horaDormir || '—'))}, acordar ${esc(String(an.metas.horaAcordar || '—'))}`);
    if (an.prefs && typeof an.prefs.nome === 'string' && an.prefs.nome) extras.push(`Nome: ${esc(an.prefs.nome.slice(0, 40))}`);
    if (an.prefs && an.prefs.tema) extras.push(`Tema: ${esc({ escuro: 'escuro', claro: 'claro', sistema: 'do sistema' }[an.prefs.tema] || an.prefs.tema)}`);
    if (Array.isArray(an.dicas) && an.dicas.length) extras.push(pl(an.dicas.length, 'dica em prática', 'dicas em prática'));
    if (an.chat && Array.isArray(an.chat.mensagens) && an.chat.mensagens.length) extras.push(`Conversa com o assistente (${pl(an.chat.mensagens.length, 'mensagem', 'mensagens')})`);
    const listaDif = d.diferentes.slice(0, 5).map((x) => `<li><b>${D.fmtData(x.arquivo.dataDormir)}</b>: aqui ${x.atual.horaDormir}–${x.atual.horaAcordar} · no arquivo ${x.arquivo.horaDormir}–${x.arquivo.horaAcordar}</li>`).join('');
    rel.innerHTML = `<div class="relatorio imp">
      <div class="imp-cab">${icone(an.formato === 'csv' ? 'estatisticas' : 'dados')}<div><b>${esc(arq.name)}</b><small>${an.formato === 'csv' ? 'Planilha do Sono em Dia' : 'Cópia de segurança do Sono em Dia'}${quando ? ` · criada em ${quando}` : ''} · ${(arq.size / 1024).toFixed(arq.size < 10240 ? 1 : 0)} KB</small></div></div>
      ${d.total ? `<div class="imp-grade">
        <div><small>Noites no arquivo</small><b>${d.total}</b></div>
        <div><small>Período</small><b>${D.fmtData(d.inicio)}${d.inicio !== d.fim ? ` – ${D.fmtData(d.fim)}` : ''}</b></div>
        <div><small>Sono médio</small><b>${D.fmtDur(d.media)}</b></div>
        <div><small>Noites na meta</small><b>${Math.round((d.naMeta / d.total) * 100)}%</b></div>
      </div>
      <h3 class="imp-sub">Comparando com o que já está aqui (${pl(d.atuais, 'noite', 'noites')})</h3>
      <ul class="imp-comp">
        <li class="ok"><b>${d.novas.length}</b> ${d.novas.length === 1 ? 'noite nova' : 'noites novas'} <span>serão adicionadas</span></li>
        <li><b>${d.iguais.length}</b> ${d.iguais.length === 1 ? 'já existe igual' : 'já existem iguais'} <span>nada muda</span></li>
        <li class="${d.diferentes.length ? 'aviso' : ''}"><b>${d.diferentes.length}</b> ${d.diferentes.length === 1 ? 'tem a mesma data com horários diferentes' : 'têm a mesma data com horários diferentes'} <span>a versão do arquivo prevalece</span></li>
      </ul>
      ${listaDif ? `<details><summary>Ver diferenças</summary><ul>${listaDif}${d.diferentes.length > 5 ? `<li>e mais ${d.diferentes.length - 5}…</li>` : ''}</ul></details>` : ''}
      ${d.demo ? `<p class="mini">${pl(d.demo, 'noite é', 'noites são')} de demonstração.</p>` : ''}` : '<p>O arquivo não tem nenhuma noite válida.</p>'}
      ${extras.length ? `<h3 class="imp-sub">Também vem no arquivo</h3><ul class="imp-extras">${extras.map((x) => `<li>${x}</li>`).join('')}</ul>` : ''}
      ${an.rejeitados.length ? `<p class="erro-txt">${an.rejeitados.length} ${an.rejeitados.length === 1 ? 'linha com problema será ignorada' : 'linhas com problema serão ignoradas'}.</p><details><summary>Ver quais</summary><ul>${an.rejeitados.slice(0, 50).map((x) => `<li>Item ${x.linha}${x.data ? ` (${esc(String(x.data))})` : ''}: ${esc(x.motivo)}</li>`).join('')}</ul></details>` : ''}
      <div class="imp-escolha">
        <p class="mini"><b>Juntar</b>: mantém suas ${d.atuais} noites e acrescenta as ${d.novas.length} novas${d.diferentes.length ? `, atualizando ${d.diferentes.length}` : ''}. Resultado: ${d.atuais + d.novas.length} noites.</p>
        <p class="mini"><b>Substituir</b>: apaga o que está aqui e fica só com o arquivo. Resultado: ${d.total} noites${d.soEmAtual ? ` (${pl(d.soEmAtual, 'noite daqui será perdida', 'noites daqui serão perdidas')})` : ''}.</p>
        <div class="linha-btn"><button class="btn btn-primario btn-peq" data-modo="mesclar"${d.total ? '' : ' disabled'}>Juntar com meus dados</button><button class="btn btn-fantasma btn-peq" data-modo="substituir"${d.total || extras.length ? '' : ' disabled'}>Substituir tudo</button><button class="btn btn-fantasma btn-peq" data-modo="cancelar">Cancelar</button></div>
      </div></div>`;
    rel.querySelectorAll('[data-modo]').forEach((b) => b.addEventListener('click', async () => {
      if (b.dataset.modo === 'cancelar') { rel.innerHTML = ''; return; }
      if (b.dataset.modo === 'substituir' && !(await confirmar({ titulo: 'Substituir seus dados?', texto: 'As noites registradas, metas e dicas atuais serão trocadas pelas do arquivo. Se quiser, baixe uma cópia antes.', ok: 'Substituir', perigo: true }))) return;
      A.aplicarBackup(an, b.dataset.modo);
      (await import('../chatbot/motor.js')).recarregarHistorico();
      aviso(b.dataset.modo === 'mesclar' ? `Pronto: ${d.novas.length + d.diferentes.length} noites adicionadas ou atualizadas.` : 'Cópia restaurada com sucesso.'); render();
    }));
  }
  $('#importar-arq', el).addEventListener('change', (e) => { const arq = e.target.files[0]; e.target.value = ''; if (arq) processarArquivo(arq); });
  ['dragenter', 'dragover'].forEach((ev) => zona.addEventListener(ev, (e) => { e.preventDefault(); zona.classList.add('arrastando'); }));
  ['dragleave', 'drop'].forEach((ev) => zona.addEventListener(ev, (e) => { e.preventDefault(); zona.classList.remove('arrastando'); }));
  zona.addEventListener('drop', (e) => { const arq = e.dataTransfer?.files?.[0]; if (arq) processarArquivo(arq); });

  $('#apagar', el).addEventListener('click', async () => {
    if (!(await confirmar({ titulo: 'Apagar todos os dados?', texto: 'Todas as noites, metas, nome, dicas em prática e a conversa com o assistente serão apagadas da sua conta. Essa ação não pode ser desfeita.', ok: 'Apagar tudo', perigo: true }))) return;
    if (!(await confirmar({ titulo: 'Tem certeza?', texto: 'Última confirmação: os dados serão apagados permanentemente.', ok: 'Sim, apagar', perigo: true }))) return;
    A.apagarTudo();
    const chat = await import('../chatbot/motor.js'); chat.limparHistorico();
    aviso('Todos os dados foram apagados.'); render();
  });

  $('#excluir-conta', el).addEventListener('click', async () => {
    if (!(await confirmar({ titulo: 'Excluir sua conta?', texto: 'A conta e tudo o que está nela (noites, metas, dicas e conversa) serão apagados do servidor. Essa ação não pode ser desfeita.', ok: 'Excluir conta', perigo: true }))) return;
    if (!(await confirmar({ titulo: 'Tem certeza?', texto: 'Última confirmação: sua conta será excluída permanentemente.', ok: 'Sim, excluir', perigo: true }))) return;
    try { await A.excluirConta(); }
    catch (e) { console.error(e); aviso(e.temporario ? 'Sem conexão com o servidor. Tente de novo.' : 'Não foi possível excluir a conta agora.', 'erro', 5000); return; }
    await Auth.sair();
    location.replace(location.pathname);
  });
}
