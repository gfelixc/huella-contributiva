// SEPE year / month <select> detection: the site header language selector must never be mistaken for them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isYearSelect, isMonthSelect, findYearSelect, findPeriodSelects, yearOptions } from '../src/sepe.js';

const LANGUAGE = { options: ['Castellano', 'Catalán', 'Euskera', 'Gallego', 'Francés', 'Inglés'] };
const YEARS = { options: ['Seleccione', '2019', '2020', '2021', '2022'] };
const MONTHS_NUM = { options: ['', '01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12'] };
const MONTHS_NAMES = { options: ['Mes', 'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'] };
const PAGE_SIZE = { options: ['10', '25', '50'] };

test('annual: the year select is found after the language selector', () => {
  assert.equal(findYearSelect([LANGUAGE, YEARS]), 1);
  assert.equal(findYearSelect([LANGUAGE, PAGE_SIZE, YEARS]), 2);
  assert.equal(findYearSelect([YEARS, LANGUAGE]), 0);
});

test('annual: no year select', () => {
  assert.equal(findYearSelect([]), -1);
  assert.equal(findYearSelect([LANGUAGE]), -1);
  assert.equal(findYearSelect([LANGUAGE, MONTHS_NUM]), -1);
  assert.ok(!isYearSelect(LANGUAGE.options));
  assert.ok(!isYearSelect(PAGE_SIZE.options));
});

test('annual: year not offered reports only the real year options', () => {
  const offered = yearOptions(['Seleccione', '2021', ' 2022 ', '2023']);
  assert.deepEqual(offered, ['2021', '2022', '2023']);
  assert.ok(!offered.includes('2020'));
  assert.deepEqual(yearOptions(LANGUAGE.options), []);
});

test('period: month/year selects are found regardless of the language selector position', () => {
  assert.deepEqual(findPeriodSelects([LANGUAGE, MONTHS_NUM, YEARS, MONTHS_NUM, YEARS]), { fromMonth: 1, fromYear: 2, toMonth: 3, toYear: 4 });
  assert.deepEqual(findPeriodSelects([MONTHS_NAMES, LANGUAGE, YEARS, MONTHS_NAMES, YEARS, LANGUAGE]), { fromMonth: 0, fromYear: 2, toMonth: 3, toYear: 4 });
  assert.deepEqual(findPeriodSelects([MONTHS_NUM, YEARS, MONTHS_NUM, YEARS]), { fromMonth: 0, fromYear: 1, toMonth: 2, toYear: 3 });
  assert.ok(isMonthSelect(MONTHS_NUM.options) && isMonthSelect(MONTHS_NAMES.options));
  assert.ok(!isMonthSelect(LANGUAGE.options) && !isMonthSelect(PAGE_SIZE.options));
});

test('period: missing month or year selects', () => {
  assert.equal(findPeriodSelects([LANGUAGE]), null);
  assert.equal(findPeriodSelects([LANGUAGE, MONTHS_NUM, YEARS]), null);
  assert.equal(findPeriodSelects([LANGUAGE, YEARS, YEARS, YEARS, YEARS]), null);
  assert.equal(findPeriodSelects([]), null);
});
