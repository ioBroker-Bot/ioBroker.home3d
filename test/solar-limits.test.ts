import assert from 'node:assert/strict';
import test from 'node:test';
import { FIELD_COLS_MAX, FIELD_ROWS_MAX, fieldCols, fieldRows } from '../frontend/vendor-ext/solar-limits';

test('a field of usual size keeps its rows and columns', () => {
    assert.equal(fieldRows(2), 2);
    assert.equal(fieldCols(4), 4);
    assert.equal(fieldRows(FIELD_ROWS_MAX), FIELD_ROWS_MAX);
    assert.equal(fieldCols(FIELD_COLS_MAX), FIELD_COLS_MAX);
});

test('a field filled over the ground without edges is cut to what the form takes', () => {
    // 20 km of ground: 17315 columns in 4 rows were 69260 modules
    assert.equal(fieldCols(17315), FIELD_COLS_MAX);
    assert.equal(fieldRows(4) * fieldCols(17315), 240);
    assert.equal(fieldRows(1e6), FIELD_ROWS_MAX);
});

test('a field has at least one module, whatever was saved', () => {
    for (const n of [0, -3, Number.NaN, Number.POSITIVE_INFINITY]) {
        assert.equal(fieldRows(n), 1);
        assert.equal(fieldCols(n), 1);
    }
    assert.equal(fieldCols(3.6), 4);
});
