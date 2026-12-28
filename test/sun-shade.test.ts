import assert from 'node:assert/strict';
import test from 'node:test';
import { blocked, type Face } from '../frontend/vendor-ext/sun-hours';
import { houseShade, paneLight, roofShade, withinOutline, type V3, type Vec2 } from '../frontend/vendor-ext/sun-shade';

const D = Math.PI / 180;
/** Towards a sun in the south (-z) at this height. */
const sun = (el: number): V3 => [0, Math.sin(el * D), -Math.cos(el * D)];
/** A window 1 m wide and 1 m high in a wall at z = 0 facing south, its sill 1 m above the ground. */
const pane: [V3, V3, V3, V3] = [
    [0, 1, -0.03],
    [1, 1, -0.03],
    [1, 2, -0.03],
    [0, 2, -0.03],
];
/** A level roof at 2.2 m over x -1 … 2 that stands `over` metres out over the wall. */
const eave = (over: number): Face => ({
    o: [-1, 2.2, -over],
    eu: [1, 0, 0],
    es: [0, 0, 1],
    n: [0, 1, 0],
    ls: 5,
    span: () => [0, 3],
});

test('without anything in the way the whole pane is in the sun', () => {
    assert.equal(paneLight(pane, sun(30), { prisms: [], faces: [], balls: [] }), true);
    assert.equal(paneLight(pane, sun(30), houseShade([], [eave(0)])), true);
    assert.equal(paneLight(pane, sun(-5), houseShade([], [])), false);
});

test('an eave shades the top of a window at a high sun, all of it at a higher one, nothing at a low one', () => {
    const shade = houseShade([], [eave(1)]);
    assert.equal(paneLight(pane, sun(10), shade), true);
    assert.equal(paneLight(pane, sun(60), shade), false);
    // at 45° an eave 1 m out and 0.2 m above the top leaves only the lowest quarter of the glass in the sun
    const m = paneLight(pane, sun(45), shade);
    assert.equal(typeof m, 'function');
    const at = m as (u: number, v: number) => number;
    assert.equal(at(0.5, 0.05), 1);
    assert.equal(at(0.5, 0.95), 0);
    assert.ok(at(0.5, 0.25) > 0 && at(0.5, 0.25) < 1);
    // a shorter eave shades less
    const short = paneLight(pane, sun(45), houseShade([], [eave(0.3)])) as (u: number, v: number) => number;
    assert.equal(short(0.5, 0.5), 1);
    assert.equal(short(0.5, 1), 0);
});

test('another part of the house beside the window shades its side', () => {
    const wing: Vec2[] = [
        [1.2, -0.5],
        [3, -0.5],
        [3, 0],
        [1.2, 0],
    ];
    const floors = [
        { elevation: 0, height: 2.5, rooms: [{ points: wing }], walls: [] },
        { elevation: 2.5, height: 2.5, rooms: [], walls: [] },
    ];
    const shade = houseShade(floors, []);
    // the sun from the south-west, low: the wing stands in the way of the right half first
    const d: V3 = [Math.sin(60 * D) * Math.cos(20 * D), Math.sin(20 * D), -Math.cos(60 * D) * Math.cos(20 * D)];
    const m = paneLight(pane, d, shade);
    assert.equal(typeof m, 'function');
    const at = m as (u: number, v: number) => number;
    assert.ok(at(0.95, 0.3) < at(0.05, 0.3));
    // a roof window is not shaded by the rooms below it
    assert.equal(paneLight(pane, d, roofShade(shade)), true);
});

test('the rooms under the roof are no bodies of their own: the roof over them is', () => {
    const room: Vec2[] = [
        [0, 0],
        [4, 0],
        [4, 4],
        [0, 4],
    ];
    assert.equal(houseShade([{ elevation: 0, height: 2.5, rooms: [{ points: room }], walls: [] }], []).prisms.length, 0);
});

test('a gable window lets the sun in through its triangle only, soft at its edge', () => {
    const triangle: Vec2[] = [
        [0, 0.5],
        [1.7, 0.5],
        [1.7, 1.9],
    ];
    assert.equal(withinOutline([1.4, 0.9], triangle), 1);
    assert.equal(withinOutline([0.3, 1.5], triangle), 0);
    assert.equal(withinOutline([2, 1], triangle), 0);
    const edge = withinOutline([1.66, 1], triangle);
    assert.ok(edge > 0 && edge < 1);
});

test('the slab of a balcony above a window shades it, one on the ground does not', () => {
    const slab: Vec2[] = [
        [-0.5, -1.5],
        [1.5, -1.5],
        [1.5, 0],
        [-0.5, 0],
    ];
    const floor = (top: number): Parameters<typeof houseShade>[0] => [
        { elevation: 0, height: 2.5, rooms: [], walls: [], slabs: [{ points: slab, top }] },
    ];
    // the slab's top at 2.5 m, 1.5 m out: a sun at 60° is behind it for the whole window, one at 10° shines below it
    assert.equal(paneLight(pane, sun(60), houseShade(floor(2.5), [])), false);
    assert.equal(paneLight(pane, sun(10), houseShade(floor(2.5), [])), true);
    assert.equal(houseShade(floor(0.1), []).prisms.length, 0);
});

test('bodies beside the rays of a pane are left out without changing its light', () => {
    // walls all around the window, near and far, in every direction
    const walls: { points: Vec2[]; height: number }[] = [];
    for (let i = -4; i <= 4; i++) {
        for (let j = -6; j <= 1; j++) {
            walls.push({
                points: [
                    [i * 1.7, j * 1.3 - 0.4],
                    [i * 1.7 + 0.6, j * 1.3 - 0.4],
                    [i * 1.7 + 0.6, j * 1.3 - 0.2],
                    [i * 1.7, j * 1.3 - 0.2],
                ],
                height: 1.2 + ((i * 7 + j * 3 + 40) % 5) * 0.6,
            });
        }
    }
    const shade = houseShade([{ elevation: 0, height: 2.5, rooms: [], walls }], []);
    let partly = 0;
    for (const [az, el] of [
        [0, 20],
        [40, 35],
        [-60, 15],
        [75, 50],
        [-20, 70],
    ]) {
        const d: V3 = [Math.sin(az * D) * Math.cos(el * D), Math.sin(el * D), -Math.cos(az * D) * Math.cos(el * D)];
        const m = paneLight(pane, d, shade);
        partly += typeof m === 'function' ? 1 : 0;
        // the pane is tested at 11 × 11 points: there its light is that of the single ray
        for (let i = 0; i <= 10; i++) {
            for (let j = 0; j <= 10; j++) {
                const lit = blocked([i / 10, 1 + j / 10, -0.03], d, shade, false) ? 0 : 1;
                assert.equal(typeof m === 'function' ? m(i / 10, j / 10) : Number(m), lit, `sun ${az}/${el} at ${i},${j}`);
            }
        }
    }
    assert.ok(partly >= 2);
});

test('a tree crown passed in with the shade is not lost: an evergreen one shades the pane', () => {
    // 3 m of crown, 6 m south of the pane, where the sun at 30° stands behind it
    const c: V3 = [0.5, 1.5 + 6 * Math.tan(30 * D), -6];
    assert.equal(paneLight(pane, sun(30), { prisms: [], faces: [], balls: [{ c, r: 3, leaf: false }] }), false);
    // beside it the pane stays in the sun, and so it does behind a crown that is counted with its leaves only
    assert.equal(paneLight(pane, sun(30), { prisms: [], faces: [], balls: [{ c: [20, c[1], -6], r: 3, leaf: false }] }), true);
    assert.equal(paneLight(pane, sun(30), { prisms: [], faces: [], balls: [{ c, r: 3, leaf: true }] }), true);
});
