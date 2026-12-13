/* Noite + cochilo no mesmo dia: dados, regras de salvar, agregação do dia, gráficos e backup (sem rede). */
import { test } from 'node:test';
import assert from 'node:assert/strict';

globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.window = { addEventListener() {} };
const A = await import('../../js/armazenamento.js');
const C = await import('../../js/calculos.js');
const B = await import('../../js/servicos/banco.js');

const noite = (data, hd, da, ha, extra = {}) => ({ dataDormir: data, horaDormir: hd, dataAcordar: da, horaAcordar: ha, latencia: 0, ...extra });
const cochilo = (data, hd, ha, extra = {}) => ({ tipo: 'cochilo', dataDormir: data, horaDormir: hd, dataAcordar: data, horaAcordar: ha, latencia: 0, ...extra });

test('registro sem tipo vira noite; tipo inválido é recusado', () => {
  assert.equal(A.validarRegistro(noite('2027-03-01', '23:00', '2027-03-02', '07:00')).registro.tipo, 'noite');
  assert.equal(A.validarRegistro(cochilo('2027-03-01', '14:00', '14:30')).registro.tipo, 'cochilo');
  const r = A.validarRegistro({ ...cochilo('2027-03-01', '14:00', '14:30'), tipo: 'sesta' });
  assert.equal(r.ok, false);
  assert.match(r.erros[0], /Tipo de sono inválido/);
});

test('cochilo passa de 8 horas → recusado (registre como noite)', () => {
  const r = A.validarRegistro(cochilo('2027-03-01', '09:00', '17:30'));
  assert.equal(r.ok, false);
  assert.match(r.erros[0], /no máximo 8 horas/);
});

test('mesmo dia: uma noite + dois cochilos salvam; segunda noite é recusada', () => {
  assert.equal(A.salvarRegistro(noite('2027-04-10', '00:30', '2027-04-10', '07:30')).ok, true);
  assert.equal(A.salvarRegistro(cochilo('2027-04-10', '13:00', '13:40')).ok, true);
  assert.equal(A.salvarRegistro(cochilo('2027-04-10', '17:00', '17:20')).ok, true);
  assert.equal(A.registrosDoDia('2027-04-10').length, 3);
  assert.equal(A.registroPorData('2027-04-10').tipo, 'noite', 'registroPorData devolve a noite');
  const outra = A.salvarRegistro(noite('2027-04-10', '22:00', '2027-04-11', '06:00'));
  assert.equal(outra.ok, false);
  assert.ok(outra.duplicado);
  assert.match(outra.erros[0], /Já existe uma noite/);
});

test('horários que se cruzam são recusados (inclusive com a noite do dia anterior)', () => {
  A.salvarRegistro(noite('2027-05-01', '23:00', '2027-05-02', '07:00'));
  const r1 = A.salvarRegistro(cochilo('2027-05-02', '06:30', '07:30'));
  assert.equal(r1.ok, false);
  assert.ok(r1.sobreposto);
  assert.match(r1.erros[0], /cruza com a noite de 01\/05\/2027/);
  assert.equal(A.salvarRegistro(cochilo('2027-05-02', '07:00', '07:30')).ok, true, 'encostar no fim não é cruzar');
  const r2 = A.salvarRegistro(cochilo('2027-05-02', '07:20', '08:00'));
  assert.match(r2.erros[0], /cruza com o cochilo/);
});

test('editar um cochilo não conflita com ele mesmo', () => {
  const s = A.salvarRegistro(cochilo('2027-06-01', '14:00', '14:30'));
  const e = A.salvarRegistro({ ...s.registro, horaAcordar: '14:50' });
  assert.equal(e.ok, true);
  assert.equal(e.editado, true);
  assert.equal(A.registrosDoDia('2027-06-01').length, 1);
});

test('o dia soma noite + cochilos; horários médios usam só a noite', () => {
  A.salvarRegistro(noite('2027-07-01', '23:00', '2027-07-02', '05:00'));      // 6h
  A.salvarRegistro(cochilo('2027-07-01', '14:00', '15:30'));                    // 1h30 (antes da noite, mesmo dia)
  const d = C.dias().find((x) => x.dataDormir === '2027-07-01');
  assert.equal(C.efetivo(d), 7 * 60 + 30);
  assert.equal(d.minNoite, 6 * 60);
  assert.equal(d.minCochilos, 90);
  assert.equal(d.horaDormir, '23:00', 'campos de horário vêm da noite');
  assert.equal(d.itens.length, 2);
  const h = C.mediaHorarios([d]);
  assert.deepEqual(h, { dormir: '23:00', acordar: '05:00' });
});

test('dia só com cochilo conta no sono, mas fica fora da regularidade', () => {
  A.salvarRegistro(cochilo('2027-08-05', '15:00', '16:00'));
  const d = C.dias().find((x) => x.dataDormir === '2027-08-05');
  assert.equal(d.soCochilo, true);
  assert.equal(C.efetivo(d), 60);
  assert.equal(C.mediaHorarios([d]), null);
  assert.equal(C.regularidade([d, d, d]).score, null);
});

test('cochilo pode fazer o dia bater a meta (8h)', () => {
  A.salvarRegistro(noite('2027-09-01', '23:30', '2027-09-02', '06:30'));    // 7h
  const antes = C.resumo(C.noPeriodo('2027-09-01', '2027-09-01'));
  assert.equal(antes.atingidas, 0);
  A.salvarRegistro(cochilo('2027-09-01', '14:00', '15:00'));                 // +1h
  const depois = C.resumo(C.noPeriodo('2027-09-01', '2027-09-01'));
  assert.equal(depois.n, 1, 'um dia, não dois');
  assert.equal(depois.atingidas, 1);
  assert.equal(depois.total, 8 * 60);
});

test('gráfico: balde do dia separa noite e cochilos', () => {
  const ag = C.agrupar('2027-09-01', '2027-09-01', 'dia');
  const b = ag.baldes[0];
  assert.equal(b.media, 8 * 60);
  assert.equal(b.mediaCochilo, 60);
  assert.equal(b.temCochilo, true);
  const semana = C.agrupar('2027-08-30', '2027-09-05', 'semana').baldes[0];
  assert.equal(semana.temCochilo, true);
});

test('resumoCochilos conta cochilos, total e média', () => {
  const r = C.resumoCochilos(C.noPeriodo('2027-04-10', '2027-04-10'));
  assert.deepEqual(r, { n: 2, total: 60, diasCom: 1, media: 30 });
  assert.equal(C.resumoCochilos(C.noPeriodo('2027-05-01', '2027-05-01')).n, 0);
});

test('lista guardada fica em ordem de data e horário', () => {
  const r = A.registrosDoDia('2027-04-10').map((x) => x.horaDormir);
  assert.deepEqual(r, ['00:30', '13:00', '17:00']);
});

test('banco: tipo vai e volta; linha antiga sem tipo vira noite', () => {
  const r = A.registrosDoDia('2027-04-10')[1];
  const l = B.registroParaLinha(r, 'u1');
  assert.equal(l.tipo, 'cochilo');
  assert.equal(B.linhaParaRegistro(l).tipo, 'cochilo');
  const { tipo, ...semTipo } = l;
  assert.equal(B.linhaParaRegistro(semTipo).tipo, 'noite');
});

test('backup: noite e cochilo da mesma data entram; cochilo repetido é recusado', () => {
  const an = A.analisarBackup({ registros: [noite('2028-01-01', '23:00', '2028-01-02', '07:00'), cochilo('2028-01-01', '14:00', '14:30'), cochilo('2028-01-01', '14:00', '14:30')] });
  assert.equal(an.validos.length, 2);
  assert.equal(an.rejeitados.length, 1);
  assert.match(an.rejeitados[0].motivo, /Cochilo duplicado/);
});

test('planilha CSV tem a coluna Tipo', () => {
  const csv = A.exportarCSV((r) => ({ naCama: C.naCama(r), efetivo: C.efetivo(r) }));
  const linhas = csv.split('\r\n');
  assert.match(linhas[0], /;Tipo$/);
  assert.ok(linhas.some((l) => /;Cochilo$/.test(l)));
  assert.ok(linhas.some((l) => /;Noite$/.test(l)));
});

test('chave do registro: noite por data, cochilo por data + horário', () => {
  assert.equal(A.chaveRegistro(noite('2028-01-01', '23:00', '2028-01-02', '07:00')), 'n:2028-01-01');
  assert.equal(A.chaveRegistro(cochilo('2028-01-01', '14:00', '14:30')), 'c:2028-01-01:14:00');
});
