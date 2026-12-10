/* Configurações: metas, preferências, registros, backup e limpeza. */
import * as D from '../datas.js';
import * as A from '../armazenamento.js';
import { icone } from '../icones.js';
import { $, esc, aviso, confirmar, botaoAjuda } from '../ui.js';
import { formMetasHTML, ligarFormMetas } from './metas.js';

/** Gera noites fictícias claramente marcadas como demonstração. */
function gerarDemo(qtd) {
  const hoje = D.hojeISO();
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

function baixar(nome, texto) {
  const blob = new Blob([texto], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = nome; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function montar(el) {
  const p = A.prefs();
  const render = () => window.dispatchEvent(new HashChangeEvent('hashchange'));
  const regs = A.registros();
  const kb = (A.usoArmazenamento() / 1024).toFixed(1);

  el.innerHTML = `
  <div class="cab-pagina entra">
    <div><div class="cab-titulo"><h1>Configurações</h1>${botaoAjuda('backup')}</div>
    <p class="sub">Metas, preferências, seus dados e informações sobre o funcionamento do site.</p></div>
  </div>
  <div class="grade grade-config">
    <section class="card entra">
      <div class="card-cab"><h2>${icone('metas')} Metas</h2></div>
      ${formMetasHTML(A.metas())}
    </section>

    <section class="card entra">
      <div class="card-cab"><h2>${icone('usuario')} Preferências</h2></div>
      <div class="campo"><label for="c-nome">Seu nome (opcional, usado na saudação)</label><input id="c-nome" maxlength="40" value="${esc(p.nome)}" placeholder="Como quer ser chamado(a)?" autocomplete="given-name"></div>
      <div class="alternar"><div><b>Tema</b><small>Escuro, claro ou igual ao sistema</small></div>
        <div class="segmentos" id="c-tema">${[['escuro', 'Escuro'], ['claro', 'Claro'], ['sistema', 'Sistema']].map(([v, r]) => `<button type="button" data-v="${v}" aria-pressed="${p.tema === v}" class="${p.tema === v ? 'ativo' : ''}">${r}</button>`).join('')}</div></div>
      <div class="alternar"><div><b>Animações</b><small>Reduza ou desative os movimentos do site</small></div>
        <div class="segmentos" id="c-anim">${[['normais', 'Normais'], ['reduzidas', 'Reduzidas'], ['desligadas', 'Desligadas']].map(([v, r]) => `<button type="button" data-v="${v}" aria-pressed="${p.animacoes === v}" class="${p.animacoes === v ? 'ativo' : ''}">${r}</button>`).join('')}</div></div>
      <div class="alternar"><div><b>Assistente flutuante</b><small>Mostra o mascote no canto das páginas</small></div>
        <label class="interruptor"><input type="checkbox" id="c-mascote" ${p.mascote ? 'checked' : ''} aria-label="Mostrar assistente flutuante"><span></span></label></div>
    </section>

    <section class="card entra">
      <div class="card-cab"><h2>${icone('livro')} Registros</h2><span class="pilula">${regs.length} ${regs.length === 1 ? 'noite' : 'noites'}</span></div>
      <p class="mini">${regs.length ? `De ${D.fmtData(regs[0].dataDormir)} a ${D.fmtData(regs[regs.length - 1].dataDormir)}.` : 'Nenhum registro ainda.'} ${A.temDemonstracao() ? `<b>${regs.filter((r) => r.demo).length}</b> são de demonstração.` : ''}</p>
      <div class="botoes-col">
        <a class="btn btn-sec" href="#registrar">${icone('editar')} Gerenciar registros (editar e excluir)</a>
        ${A.temDemonstracao()
          ? `<button class="btn btn-sec" id="demo-rem">${icone('lixo')} Remover dados de demonstração</button>`
          : `<div class="linha-btn"><button class="btn btn-sec" id="demo-60">${icone('brilho')} Carregar demonstração (60 noites)</button><button class="btn btn-fantasma" id="demo-3a">3 anos (teste de desempenho)</button></div>`}
      </div>
    </section>

    <section class="card entra">
      <div class="card-cab"><h2>${icone('dados')} Backup</h2></div>
      <p class="mini">Exporte seus dados em JSON para guardar ou levar a outro dispositivo. Na importação, datas inválidas (como 29/02 em ano não bissexto) são rejeitadas.</p>
      <div class="botoes-col">
        <button class="btn btn-primario" id="exportar">${icone('download')} Exportar backup (JSON)</button>
        <label class="btn btn-sec" for="importar-arq">${icone('upload')} Importar backup</label>
        <input type="file" id="importar-arq" accept="application/json,.json" class="sr">
      </div>
      <div id="relatorio"></div>
    </section>

    <section class="card entra zona-perigo">
      <div class="card-cab"><h2>${icone('alerta')} Limpeza dos dados</h2></div>
      <p class="mini">Remove registros, metas, preferências e histórico do chat deste navegador. Não pode ser desfeito.</p>
      <button class="btn btn-perigo" id="apagar">${icone('lixo')} Apagar todos os dados</button>
    </section>

    <section class="card entra">
      <div class="card-cab"><h2>${icone('sobre')} Como o sistema funciona</h2></div>
      <ul class="info-lista">
        <li>Os dados ficam no <b>localStorage</b> deste navegador (prefixo <code>${A.PREFIXO}</code>), sem cadastro e sem servidor.</li>
        <li>Não há sincronização automática entre dispositivos — use o backup.</li>
        <li>Espaço usado: <b>${kb} KB</b>. O histórico do chat tem limite próprio de ~200 KB.</li>
        <li>Cálculos de data tratam anos bissextos e noites que passam da meia-noite.</li>
        <li>Gráficos com Chart.js local, desenhados sob demanda.</li>
        <li>Versão dos dados: ${A.VERSAO_DADOS}.</li>
      </ul>
    </section>
  </div>`;

  ligarFormMetas(el, render);

  $('#c-nome', el).addEventListener('change', (e) => { A.salvarPrefs({ nome: e.target.value.trim() }); aviso('Nome salvo.'); });
  const seg = (id, chave, msg) => $(id, el).addEventListener('click', (e) => {
    const b = e.target.closest('[data-v]'); if (!b) return;
    $(id, el).querySelectorAll('[data-v]').forEach((x) => { x.classList.toggle('ativo', x === b); x.setAttribute('aria-pressed', x === b); });
    A.salvarPrefs({ [chave]: b.dataset.v }); aviso(msg);
  });
  seg('#c-tema', 'tema', 'Tema atualizado.');
  seg('#c-anim', 'animacoes', 'Preferência de animações salva.');
  $('#c-mascote', el).addEventListener('change', (e) => { A.salvarPrefs({ mascote: e.target.checked }); aviso(e.target.checked ? 'Assistente flutuante ativado.' : 'Assistente flutuante oculto.'); });

  $('#demo-60', el)?.addEventListener('click', () => { const n = A.adicionarVarios(gerarDemo(60)); aviso(`${n} noites de demonstração carregadas.`); render(); });
  $('#demo-3a', el)?.addEventListener('click', async () => {
    if (!(await confirmar({ titulo: 'Carregar 3 anos de demonstração?', texto: 'Serão criadas cerca de 1.095 noites fictícias, marcadas como demonstração, para testar o desempenho. Você pode removê-las depois.', ok: 'Carregar' }))) return;
    const n = A.adicionarVarios(gerarDemo(1095)); aviso(`${n} noites de demonstração carregadas.`); render();
  });
  $('#demo-rem', el)?.addEventListener('click', async () => {
    if (!(await confirmar({ titulo: 'Remover demonstração?', texto: 'Apenas os registros marcados como demonstração serão apagados.', ok: 'Remover', perigo: true }))) return;
    const n = A.removerDemonstracao(); aviso(`${n} registros de demonstração removidos.`); render();
  });

  $('#exportar', el).addEventListener('click', () => {
    baixar(`sono-em-dia-backup-${D.hojeISO()}.json`, JSON.stringify(A.exportarBackup(), null, 2));
    aviso('Backup exportado.');
  });
  $('#importar-arq', el).addEventListener('change', async (e) => {
    const arq = e.target.files[0]; e.target.value = '';
    if (!arq) return;
    if (arq.size > 5 * 1024 * 1024) { aviso('Arquivo muito grande (máx. 5 MB).', 'erro'); return; }
    let obj;
    try { obj = JSON.parse(await arq.text()); } catch { aviso('O arquivo não é um JSON válido.', 'erro'); return; }
    const an = A.analisarBackup(obj);
    const rel = $('#relatorio', el);
    if (!an.ok) { rel.innerHTML = `<div class="erros">${esc(an.erro)}</div>`; return; }
    rel.innerHTML = `<div class="relatorio"><p><b>${an.validos.length}</b> registros válidos · <b>${an.rejeitados.length}</b> rejeitados</p>
      ${an.rejeitados.length ? `<details><summary>Ver rejeitados</summary><ul>${an.rejeitados.slice(0, 50).map((r) => `<li>Item ${r.linha}${r.data ? ` (${esc(String(r.data))})` : ''}: ${esc(r.motivo)}</li>`).join('')}</ul></details>` : ''}
      ${an.validos.length ? `<div class="linha-btn"><button class="btn btn-primario btn-peq" data-modo="mesclar">Mesclar com meus dados</button><button class="btn btn-fantasma btn-peq" data-modo="substituir">Substituir tudo</button></div>` : ''}</div>`;
    rel.querySelectorAll('[data-modo]').forEach((b) => b.addEventListener('click', async () => {
      if (b.dataset.modo === 'substituir' && !(await confirmar({ titulo: 'Substituir todos os registros?', texto: 'Seus registros atuais serão trocados pelos do backup.', ok: 'Substituir', perigo: true }))) return;
      A.aplicarBackup(an, b.dataset.modo);
      aviso('Backup importado com sucesso.'); render();
    }));
  });

  $('#apagar', el).addEventListener('click', async () => {
    if (!(await confirmar({ titulo: 'Apagar todos os dados?', texto: 'Todos os registros, metas, preferências e o histórico do chat serão removidos deste navegador. Essa ação não pode ser desfeita.', ok: 'Apagar tudo', perigo: true }))) return;
    if (!(await confirmar({ titulo: 'Tem certeza?', texto: 'Última confirmação: os dados serão apagados permanentemente.', ok: 'Sim, apagar', perigo: true }))) return;
    A.apagarTudo();
    const chat = await import('../chatbot/motor.js'); chat.limparHistorico();
    aviso('Todos os dados foram apagados.'); render();
  });
}
