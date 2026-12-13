/* Testes de unidade: cálculos, agregação de 30 anos e camada de dados (sem rede). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as D from '../../js/datas.js';

// O módulo de dados agenda envios; sem conta ligada, nada sai para a rede.
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.window = { addEventListener() {} };
const A = await import('../../js/armazenamento.js');
const C = await import('../../js/calculos.js');
const B = await import('../../js/servicos/banco.js');
const { posicoes } = await import('../../js/componentes/faixaNoite.js');

function gerarAnos(anos) {
  const lista = []; let semente = 7;
  const rnd = () => { semente = (semente * 1103515245 + 12345) % 2147483648; return semente / 2147483648; };
  let d = D.INAUGURACAO; const fim = D.somarDias(D.INAUGURACAO, Math.round(anos * 365.25));
  while (d < fim) {
    const deitar = 22 * 60 + Math.round(rnd() * 120);
    const dur = 360 + Math.round(rnd() * 180);
    const ini = D.paraHora(deitar % 1440);
    const dataDormir = d;
    const acordar = D.somarMinutos(dataDormir, ini, dur);
    lista.push({ dataDormir, horaDormir: ini, dataAcordar: acordar.data, horaAcordar: acordar.hora, latencia: Math.round(rnd() * 30), despertares: 1, tempoAcordado: Math.round(rnd() * 20), sensacao: 1 + Math.floor(rnd() * 5) });
    d = D.somarDias(d, 1);
  }
  return lista;
}

const lista30 = gerarAnos(30);
const t0 = performance.now();
const n = A.adicionarVarios(lista30);
const tCarga = performance.now() - t0;

test('aceita 30 anos de noites (~11 mil registros) rapidamente', () => {
  assert.ok(n > 10900, `esperava ~10957 noites, recebeu ${n}`);
  assert.equal(A.registros().length, n);
  assert.ok(tCarga < 3000, `carga levou ${tCarga.toFixed(0)}ms`);
});

test('agrupamento automático escolhe ano para 30 anos e preserva a média exata', () => {
  const r = A.registros();
  const ini = r[0].dataDormir, fim = r[r.length - 1].dataDormir;
  const t = performance.now();
  const ag = C.agrupar(ini, fim);
  const ms = performance.now() - t;
  assert.equal(ag.modo, 'ano');
  assert.ok(ag.baldes.length <= 32, `${ag.baldes.length} baldes`);
  assert.equal(ag.baldes.reduce((s, b) => s + b.n, 0), r.length, 'nenhuma noite perdida ao agrupar');
  const total = r.reduce((s, x) => s + C.efetivo(x), 0);
  const totalBaldes = ag.baldes.reduce((s, b) => s + (b.total || 0), 0);
  assert.equal(totalBaldes, total, 'soma dos baldes = soma dos registros');
  assert.ok(ms < 500, `agrupar levou ${ms.toFixed(0)}ms`);
});

test('agrupamentos por mês, semana e dia continuam corretos em 10 anos', () => {
  const r = A.registros();
  const ini = r[0].dataDormir, fim = D.somarDias(ini, 3652);
  for (const modo of ['mes', 'semana', 'dia']) {
    const ag = C.agrupar(ini, fim, modo);
    assert.equal(ag.baldes.reduce((s, b) => s + b.n, 0), C.noPeriodo(ini, fim).length, modo);
  }
});

test('noPeriodo (busca binária) devolve o mesmo que um filtro simples', () => {
  const r = A.registros();
  const casos = [[r[0].dataDormir, r[50].dataDormir], ['2030-02-28', '2031-03-01'], ['2001-01-01', '2026-12-31'], ['2060-01-01', '2061-01-01'], ['2040-06-15', '2040-06-15']];
  for (const [i, f] of casos) {
    assert.deepEqual(C.noPeriodo(i, f).map((x) => x.id), r.filter((x) => x.dataDormir >= i && x.dataDormir <= f).map((x) => x.id), `${i}..${f}`);
  }
});

test('agregação visual não altera os registros armazenados', () => {
  const antes = JSON.stringify(A.registros());
  C.agrupar(A.registros()[0].dataDormir, A.registros().at(-1).dataDormir, 'mes');
  C.semanas(A.registros()[0].dataDormir, A.registros().at(-1).dataDormir);
  assert.equal(JSON.stringify(A.registros()), antes);
});

test('impede duas noites na mesma data e valida horários', () => {
  const r0 = A.registros()[10];
  const dup = A.salvarRegistro({ ...r0, id: undefined });
  assert.equal(dup.ok, false);
  assert.match(dup.erros[0], /Já existe uma noite/);
  assert.ok(dup.duplicado);
  const ruim = A.validarRegistro({ dataDormir: '2027-01-01', horaDormir: '23:00', dataAcordar: '2027-01-01', horaAcordar: '22:00' });
  assert.equal(ruim.ok, false);
  const antes = A.validarRegistro({ dataDormir: '2025-01-01', horaDormir: '23:00', dataAcordar: '2025-01-02', horaAcordar: '07:00' });
  assert.equal(antes.ok, false);
});

test('ids viram UUID (compatível com o banco)', () => {
  assert.match(A.registros()[0].id, /^[0-9a-f-]{36}$/);
  const v = A.validarRegistro({ id: 'r-antigo-123', dataDormir: '2070-01-01', horaDormir: '23:00', dataAcordar: '2070-01-02', horaAcordar: '07:00' });
  assert.match(v.registro.id, /^[0-9a-f-]{36}$/);
});

test('conversão app ↔ banco é reversível', () => {
  const r = A.registros()[123];
  const linha = B.registroParaLinha(r, 'u1');
  const volta = B.linhaParaRegistro({ ...linha, hora_dormir: r.horaDormir + ':00', hora_acordar: r.horaAcordar + ':00', atualizado_em: r.atualizadoEm });
  for (const k of ['id', 'dataDormir', 'horaDormir', 'dataAcordar', 'horaAcordar', 'latencia', 'despertares', 'tempoAcordado', 'sensacao', 'obs']) assert.equal(volta[k], r[k], k);
  assert.deepEqual(B.perfilParaLinha({ metaHoras: 7.5, nome: 'X', dicas: ['a'], tema: 'claro' }), { meta_horas: 7.5, nome: 'X', dicas_praticando: ['a'] });
});

test('faixa da noite posiciona noites que viram o dia', () => {
  const p = posicoes('23:00', '07:00');
  assert.ok(p.ini > 20 && p.ini < 30 && p.fim > 60 && p.fim < 70, JSON.stringify(p));
  const q = posicoes('01:30', '09:00');
  assert.ok(q.ini > p.ini && q.fim > p.fim);
  const tarde = posicoes('03:00', '13:30');
  assert.ok(tarde.fim <= 100);
});

test('erros temporários × definitivos na sincronização', () => {
  globalThis.navigator ??= { onLine: true };
  assert.equal(B.erroTemporario({ message: 'TypeError: Failed to fetch' }), true);
  assert.equal(B.erroTemporario({ status: 503, message: 'x' }), true);
  assert.equal(B.erroTemporario({ status: 409, code: '23505', message: 'duplicate key' }), false);
  assert.equal(B.erroTemporario({ status: 403, code: '42501', message: 'row-level security' }), false);
});
