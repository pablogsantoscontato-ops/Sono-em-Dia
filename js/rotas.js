/* Rotas com # (funciona no GitHub Pages sem erro 404 ao recarregar). */
export const PAGINAS = [
  { id: 'dashboard', titulo: 'Dashboard', icone: 'dashboard', grupo: 'Acompanhar', principal: true },
  { id: 'registrar', titulo: 'Registrar sono', icone: 'registrar', grupo: 'Acompanhar', principal: true },
  { id: 'estatisticas', titulo: 'Estatísticas', icone: 'estatisticas', grupo: 'Acompanhar', principal: true },
  { id: 'calendario', titulo: 'Calendário', icone: 'calendario', grupo: 'Acompanhar', principal: true },
  { id: 'metas', titulo: 'Metas e progresso', icone: 'metas', grupo: 'Acompanhar' },
  { id: 'planejador', titulo: 'Planejador de Sono', icone: 'planejador', grupo: 'Ferramentas' },
  { id: 'assistente', titulo: 'Assistente do Sono', icone: 'assistente', grupo: 'Ferramentas' },
  { id: 'perguntas', titulo: 'Perguntas (FAQ)', icone: 'perguntas', grupo: 'Conteúdo' },
  { id: 'dicas', titulo: 'Dicas', icone: 'dicas', grupo: 'Conteúdo' },
  { id: 'ajuda', titulo: 'Ajuda', icone: 'ajuda', grupo: 'Conteúdo' },
  { id: 'sobre', titulo: 'Sobre', icone: 'sobre', grupo: 'Conteúdo' },
  { id: 'config', titulo: 'Configurações', icone: 'config', grupo: 'Sistema' },
];
export const ALIASES = { faq: 'perguntas', configuracoes: 'config', inicio: 'dashboard', calculadora: 'planejador' };

export function lerRota() {
  const h = decodeURIComponent(location.hash.replace(/^#\/?/, ''));
  const [caminho, qs = ''] = h.split('?');
  let id = (caminho || 'dashboard').toLowerCase();
  const params = Object.fromEntries(new URLSearchParams(qs));
  if (ALIASES[id]) { if (id === 'calculadora') params.aba = 'calculadora'; id = ALIASES[id]; }
  if (!PAGINAS.some((p) => p.id === id)) id = 'dashboard';
  return { id, params };
}

export function ir(id, params) {
  const qs = params ? '?' + new URLSearchParams(params).toString() : '';
  const novo = '#' + id + qs;
  if (location.hash === novo) window.dispatchEvent(new HashChangeEvent('hashchange'));
  else location.hash = novo;
}
