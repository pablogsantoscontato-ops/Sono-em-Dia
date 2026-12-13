/* Página Sobre: o que é, tecnologias, perguntas gerais e créditos. */
import { icone, logo } from '../icones.js';
import { $ } from '../ui.js';
import { itemSanfona, destacar } from '../componentes/busca.js';

const TECNOLOGIAS = [
  ['codigo', 'HTML', 'Estrutura das páginas.'],
  ['brilho', 'CSS', 'Visual, layout responsivo para celular e computador, temas claro/escuro e animações.'],
  ['config', 'JavaScript', 'Funcionalidades, cálculos, calendário e o chatbot local.'],
  ['estatisticas', 'Chart.js', 'Gráficos, carregados só quando aparecem na tela.'],
  ['dados', 'Supabase', 'Contas, login e banco de dados PostgreSQL com acesso restrito a cada pessoa.'],
  ['brilho', 'Vite', 'Empacotamento e publicação do site.'],
  ['lua', 'SVG', 'Mini logo, mascote e ícones.'],
  ['github', 'GitHub Pages', 'Publicação do site.'],
];
const FAQ = [
  ['Preciso criar conta?', 'Sim. A conta guarda suas noites com segurança e permite usar o site em qualquer aparelho.'],
  ['Onde ficam meus dados?', 'Na sua conta, não no navegador. Ficam num banco de dados protegido, e só você consegue ler e alterar suas noites. Limpar o navegador ou trocar de aparelho não apaga nada: é só entrar de novo.'],
  ['Posso usar em mais de um dispositivo?', 'Sim. Entre com o mesmo e-mail e senha em qualquer celular ou computador.'],
  ['O Assistente do Sono usa inteligência artificial externa?', 'Não. Ele funciona localmente, no próprio site, com palavras-chave e reconhecimento de intenções.'],
  ['O site substitui uma avaliação médica?', 'Não. As informações são gerais e não servem como diagnóstico.'],
  ['Funciona sem internet?', 'Depois de aberto, sim: você continua registrando e vendo gráficos. As alterações esperam no aparelho só até a conexão voltar, e aí vão para a sua conta.'],
];

export function montar(el) {
  el.innerHTML = `
  <section class="sobre-heroi card entra">
    <div class="sobre-logo">${logo(88)}</div>
    <div>
      <span class="pilula roxo">v2.0</span>
      <h1>Sono em Dia</h1>
      <p class="sub">Um site para acompanhar seus hábitos de sono, com registros, gráficos, calendário, metas, planejador e um assistente local, com seus dados salvos na sua conta.</p>
    </div>
  </section>

  <section class="grade grade-sobre">
    <article class="card entra">
      <div class="card-cab"><h2>${icone('codigo')} Tecnologias utilizadas</h2></div>
      <ul class="tec-lista">${TECNOLOGIAS.map(([ic, n, d]) => `<li><span class="tile-ic">${icone(ic)}</span><div><b>${n}</b><small>${d}</small></div></li>`).join('')}</ul>
    </article>
    <article class="card entra">
      <div class="card-cab"><h2>${icone('perguntas')} Perguntas gerais sobre o site</h2></div>
      <div class="sanfona" id="faq-sobre"></div>
    </article>
  </section>

  <section class="creditos card entra" aria-labelledby="cred-tit">
    <div class="creditos-ic">${icone('coracao')}</div>
    <div>
      <h2 id="cred-tit">Créditos</h2>
      <p class="creditos-txt">Desenvolvido por <b>Pablo Gonçalves Santos</b> + <b>Claude</b> e outras inteligências artificiais.</p>
      <p class="mini">Projeto Sono em Dia · ${new Date().getFullYear()}</p>
    </div>
  </section>`;
  const box = $('#faq-sobre', el);
  FAQ.forEach(([p, r], i) => box.appendChild(itemSanfona({ id: 'sobre' + i, titulo: p, termos: [], corpo: (b) => { const x = document.createElement('p'); destacar(x, r, []); b.appendChild(x); } })));
}
