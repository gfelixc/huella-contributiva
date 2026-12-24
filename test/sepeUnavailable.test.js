// Confirmed-unavailable SEPE years (outside SEPE's year window): persistence, refresh planning, report and dashboard.
// Synthetic data only; file-based tests use a temporary HUELLA_OUTPUT_DIR.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const TMP = await fs.mkdtemp(path.join(os.tmpdir(), 'huella-sepe-unavail-'));
process.env.HUELLA_OUTPUT_DIR = TMP;

const S = await import('../src/sepe.js');
const { buildContributionsReport } = await import('../src/contributionsReport.js');
const { planStep } = await import('../src/refreshAll.js');
const { createRequire } = await import('node:module');
const M = createRequire(import.meta.url)('../dashboard/model.cjs');

const select = (id, opts) => '<select name="' + id + '" id="' + id + '">' + opts.map((o) => '<option value="' + o + '">' + o + '</option>').join('\n') + '</select>';
const RECENT = ['2026', '2025', '2024', '2023', '2022'];
const annualHtml = (years) => '<html><body>' + select('idioma', ['Castellano', 'English']) + select('age', years) + '</body></html>';
const periodHtml = (years) => '<html><body>' + select('idioma', ['Castellano']) + select('desdeMes', ['01', '02']) + select('desdeAge', years) + select('hastaMes', ['01']) + select('hastaAge', years) + '</body></html>';
const SUMMARY = path.join(TMP, 'sepe-benefits.summary.json');
const readSummary = async () => JSON.parse(await fs.readFile(SUMMARY, 'utf8'));

test.after(async () => { await fs.rm(TMP, { recursive: true, force: true }); });

test('pure: older than the offered years, snapshot options, inference, coverage, merge', () => {
  assert.ok(S.olderThanOffered(2020, [2026, 2022], [2025, 2022]));
  assert.ok(!S.olderThanOffered(2022, RECENT, RECENT));
  assert.ok(!S.olderThanOffered(2027, RECENT, RECENT));
  assert.ok(!S.olderThanOffered(2020, RECENT, []));
  assert.deepEqual(S.selectOptionsById(annualHtml(RECENT), 'age'), RECENT);
  assert.deepEqual(S.selectOptionsById(annualHtml(RECENT), 'missing'), []);
  const inf = S.unavailableFromSnapshots([{ year: 2020, day: '2026-12-24', years: RECENT.map(Number) }], [{ year: 2020, day: '2026-12-24', years: RECENT.map(Number) }]);
  assert.deepEqual(inf, [{ year: 2020, availableYears: [2022, 2023, 2024, 2025, 2026], availableFrom: 2022, availableTo: 2026, checkedAt: '2026-12-24', source: 'page snapshots' }]);
  // Only the annual form saved → not confirmed.
  assert.deepEqual(S.unavailableFromSnapshots([{ year: 2020, day: '2026-12-24', years: [2022] }], []), []);
  // Period form offers the year → not confirmed.
  assert.deepEqual(S.unavailableFromSnapshots([{ year: 2020, day: '2026-12-24', years: RECENT.map(Number) }], [{ year: 2020, day: '2026-12-24', years: [2020, 2021] }]), []);
  assert.ok(S.certificateCoversYear(2020, [{ label: 'annual-2020' }]));
  assert.ok(S.certificateCoversYear(2020, [{ label: 'period-202004-202007' }]));
  assert.ok(!S.certificateCoversYear(2020, [{ label: 'annual-2021' }, { label: 'period-202101-202103' }]));
  assert.ok(S.certificateCoversYear(2020, [], [{ kind: 'manual', status: 'ok', periodFrom: '2020-05', periodTo: '2020-06' }]));
  const merged = S.mergeUnavailableYears([[{ year: 2020, checkedAt: '2026-12-01' }], [{ year: 2020, checkedAt: '2026-12-24' }, { year: 2019, checkedAt: '2026-12-24' }]], { files: [{ label: 'annual-2019' }] });
  assert.deepEqual(merged, [{ year: 2020, checkedAt: '2026-12-24' }]);
});

test('summary: snapshots confirm the year, re-summarize preserves it, a covering PDF clears it', async () => {
  await fs.writeFile(path.join(TMP, 'sepe-2026-12-24-annual-2020-page.html'), annualHtml(RECENT));
  // Annual snapshot only: nothing confirmed, nothing written.
  let sum = await S.summarizeSepe();
  assert.deepEqual(sum.unavailableYears, []);
  await fs.writeFile(path.join(TMP, 'sepe-2026-12-24-period-fallback-2020-page.html'), periodHtml(RECENT));
  sum = await S.summarizeSepe();
  assert.equal(sum.unavailableYears.length, 1);
  assert.deepEqual(sum.unavailableYears[0].availableYears, [2022, 2023, 2024, 2025, 2026]);
  assert.equal(sum.unavailableYears[0].checkedAt, '2026-12-24');
  assert.deepEqual((await readSummary()).unavailableYears, sum.unavailableYears);
  // Snapshots removed: the stored entry is preserved on re-summarize.
  await fs.rm(path.join(TMP, 'sepe-2026-12-24-annual-2020-page.html'));
  await fs.rm(path.join(TMP, 'sepe-2026-12-24-period-fallback-2020-page.html'));
  sum = await S.summarizeSepe();
  assert.deepEqual(sum.unavailableYears.map((u) => u.year), [2020]);
  assert.deepEqual((await readSummary()).unavailableYears.map((u) => u.year), [2020]);
  // A period certificate covering 2020 is placed in the folder: the mark is dropped.
  await fs.writeFile(path.join(TMP, 'sepe-2026-12-24-period-202004-202007.txt'), 'Certificado de importes percibidos por periodo\n');
  sum = await S.summarizeSepe();
  assert.deepEqual(sum.unavailableYears, []);
  assert.deepEqual((await readSummary()).unavailableYears, []);
  await fs.rm(path.join(TMP, 'sepe-2026-12-24-period-202004-202007.txt'));
});

test('refresh-all: confirmed-unavailable years are resolved unless --force', () => {
  const base = {
    today: '2026-12-24', basesDay: '2026-12-24', workHistoryDay: '2026-12-24', quotaSaved: true, quotaGaps: [], paidSaved: true, paidGaps: [],
    regYears: [], regStatus: {}, sepeYears: [2020], sepeSavedYears: [],
  };
  assert.equal(planStep('sepe', { ...base, sepeUnavailableYears: [] }).action, 'fetch');
  const p = planStep('sepe', { ...base, sepeUnavailableYears: [2020] });
  assert.equal(p.action, 'skip');
  assert.match(p.reason, /2020 not available from SEPE/);
  assert.equal(planStep('sepe', { ...base, sepeUnavailableYears: [2020] }, { force: true }).action, 'fetch');
  const mixed = planStep('sepe', { ...base, sepeYears: [2020, 2023], sepeUnavailableYears: [2020] });
  assert.deepEqual(mixed.args, { years: [2023] });
});

const BP = [{ kind: 'erte-suspension', from: '2020-04-16', to: '2020-07-12', days: 88, months: ['2020-04', '2020-05', '2020-06', '2020-07'] }];

test('combined report and dashboard: "no disponible en SEPE" vs "pendiente"', () => {
  const pending = buildContributionsReport({ benefitPeriods: BP });
  const pn = pending.notes.find((n) => n.type === 'benefit-period');
  assert.equal(pn.sepeStatus, 'pending');
  assert.match(pn.message, /no SEPE certificate saved/);
  const pItems = M.issues(M.normalizeReport(pending));
  assert.ok(pItems.some((i) => i.title === 'SEPE pendiente'));
  assert.ok(!pItems.some((i) => /no disponible en SEPE/.test(i.title)));

  const unav = buildContributionsReport({ benefitPeriods: BP, sepeUnavailableYears: [{ year: 2020, availableYears: [2022, 2023, 2024, 2025, 2026], checkedAt: '2026-12-24' }] });
  const un = unav.notes.find((n) => n.type === 'benefit-period');
  assert.equal(un.sepeStatus, 'unavailable');
  assert.match(un.message, /not available from SEPE/);
  const model = M.normalizeReport(unav);
  const items = M.issues(model);
  assert.ok(items.some((i) => i.title === 'SEPE: no disponible en SEPE' && i.level === 'info'));
  assert.ok(!items.some((i) => i.title === 'SEPE pendiente'));
  assert.equal(model.benefitPeriods[0].sepeUnavailable, true);
  assert.match(items.find((i) => i.level === 'erte').text, /No disponible en SEPE/);

  // Another unavailable year does not change this period.
  const other = buildContributionsReport({ benefitPeriods: BP, sepeUnavailableYears: [2019] });
  assert.equal(other.notes.find((n) => n.type === 'benefit-period').sepeStatus, 'pending');
});
