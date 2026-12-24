
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { periodFallbackForYear, uncoveredBenefitMonths, periodOfLabel, periodYearsOffered } from '../src/sepe.js';

// Synthetic benefit periods only.
const BP = [{ months: ['2020-04', '2020-05', '2020-06', '2020-07'] }];
const RECENT = ['2026', '2025', '2024', '2023', '2022'];

test('fallback period covers the benefit months of the year', () => {
  assert.deepEqual(periodFallbackForYear(2020, BP), { from: '2020-04', to: '2020-07', months: ['2020-04', '2020-05', '2020-06', '2020-07'], benefitMonths: ['2020-04', '2020-05', '2020-06', '2020-07'] });
});

test('fallback period is the whole year without benefit months in that year', () => {
  const p = periodFallbackForYear(2019, BP);
  assert.equal(p.from, '2019-01'); assert.equal(p.to, '2019-12');
  assert.deepEqual(periodFallbackForYear(2019, []).benefitMonths, []);
});

test('fallback period widens across a year boundary, never beyond 12 months', () => {
  const cross = [{ months: ['2019-11', '2019-12', '2020-01', '2020-02'] }];
  const p = periodFallbackForYear(2020, cross);
  assert.equal(p.from, '2019-11'); assert.equal(p.to, '2020-02');
  const long = [{ months: Array.from({ length: 14 }, (_, i) => (i < 2 ? '2019-' + String(11 + i) : '2020-' + String(i - 1).padStart(2, '0'))) }];
  const q = periodFallbackForYear(2020, long);
  const span = (Number(q.to.slice(0, 4)) * 12 + Number(q.to.slice(5))) - (Number(q.from.slice(0, 4)) * 12 + Number(q.from.slice(5))) + 1;
  assert.ok(span <= 12, 'span ' + span);
});

test('saved period labels', () => {
  assert.deepEqual(periodOfLabel('period-202004-202007'), { from: '2020-04', to: '2020-07' });
  assert.equal(periodOfLabel('annual-2020'), null);
  assert.equal(periodOfLabel('period-fallback-2020-page'), null);
});

test('coverage of the benefit months by saved period certificates', () => {
  assert.deepEqual(uncoveredBenefitMonths(2020, BP, []), BP[0].months);
  assert.deepEqual(uncoveredBenefitMonths(2020, BP, [{ from: '2020-04', to: '2020-07' }]), []);
  assert.deepEqual(uncoveredBenefitMonths(2020, BP, [{ from: '2020-01', to: '2020-05' }]), ['2020-06', '2020-07']);
  assert.deepEqual(uncoveredBenefitMonths(2020, BP, [{ from: '2020-04', to: '2020-05' }, { from: '2020-06', to: '2020-07' }]), []);
  assert.deepEqual(uncoveredBenefitMonths(2021, [], []), ['2021-01']);
  assert.deepEqual(uncoveredBenefitMonths(2021, [], [{ from: '2021-03', to: '2021-04' }]), []);
});

test('period form year lists', () => {
  assert.deepEqual(periodYearsOffered({ from: '2020-04', to: '2020-07' }, RECENT, RECENT), { ok: false, missing: ['2020'] });
  assert.deepEqual(periodYearsOffered({ from: '2020-04', to: '2020-07' }, ['2021', '2020', '2019'], ['2021', '2020']), { ok: true, missing: [] });
  assert.deepEqual(periodYearsOffered({ from: '2019-12', to: '2020-02' }, RECENT, RECENT), { ok: false, missing: ['2019', '2020'] });
  // Free text inputs: no options to check in advance.
  assert.deepEqual(periodYearsOffered({ from: '2020-04', to: '2020-07' }, [], []), { ok: true, missing: [] });
});
