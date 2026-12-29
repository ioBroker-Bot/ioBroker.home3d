// A wall is built in pieces, cut from its footprint at the edges of its openings. An opening flush with the wall's end
// (a passage across a corner on a straight wall, where the slope of its top changes) leaves a piece without width
// there: it has corners enough to be drawn and stood in the gap as a thin sheet, as high as the wall. Pure (no three.js).

type P = readonly [number, number];

/** Whether a piece of a wall's footprint has no area to build on (m², less than a tenth of a millimetre of a wall). */
export function isSliver(poly: readonly P[]): boolean {
    let twice = 0;
    for (let i = 0; i < poly.length; i++) {
        const a = poly[i];
        const b = poly[(i + 1) % poly.length];
        twice += a[0] * b[1] - b[0] * a[1];
    }
    return Math.abs(twice) / 2 < 1e-5;
}
