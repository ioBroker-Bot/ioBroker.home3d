// The size of a solar field: the editor's form takes at most 40 rows of 60 modules, but "Fläche füllen" counted what
// fits the face without a limit. On the ground, which has no edges (20 km wide in solar.ts), that made 17315 columns
// in 4 rows: 69260 modules, saved with the plan, and the browser hung on every load. The limits of the form now hold
// wherever modules are counted or drawn, so a plan saved with such a field opens again and can be repaired.
// Pure; patch `solarFieldLimits` in tasks.ts.

/** The most rows of a field, as the editor's form takes them. */
export const FIELD_ROWS_MAX = 40;

/** The most modules in a row, as the editor's form takes them. */
export const FIELD_COLS_MAX = 60;

const within = (n: number, max: number): number => (Number.isFinite(n) ? Math.max(1, Math.min(max, Math.round(n))) : 1);

/** Rows of a field within the limit (at least one). */
export const fieldRows = (rows: number): number => within(rows, FIELD_ROWS_MAX);

/** Modules in a row within the limit (at least one). */
export const fieldCols = (cols: number): number => within(cols, FIELD_COLS_MAX);
