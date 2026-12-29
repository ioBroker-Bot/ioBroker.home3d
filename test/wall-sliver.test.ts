import assert from 'node:assert/strict';
import test from 'node:test';
import { isSliver } from '../frontend/vendor-ext/wall-sliver';

type P = [number, number];
interface Wall {
    a: P;
    footprint: P[];
    sources: { edge: number }[];
}

// the 3D view's own geometry; its imports end in .ts, which the types of the tests do not allow
const { generateWalls } = require('../src-www/src/geometry/walls') as {
    generateWalls: (rooms: unknown[], options: { exterior: number; interior: number }) => { walls: Wall[] };
};
const { clipAlong } = require('../src-www/src/viewer/build') as {
    clipAlong: (poly: P[], origin: P, axis: P, t0: number, t1: number) => P[];
};

test('wall sliver: a passage across a corner on a straight wall leaves no piece at the end of the next wall', () => {
    // the wall on the right goes on straight at z -4.385, where the slope of its top changes
    const room = {
        id: 'r',
        name: 'r',
        area_id: null,
        floor_material: 'wood',
        points: [
            [0, 0],
            [0, -5.37],
            [7.225, -5.37],
            [7.225, -4.385],
            [7.225, 0],
        ],
        wall_slopes: [null, null, [4.365, 4.725], [4.725, 3.13], null],
    };
    const { walls } = generateWalls([room], { exterior: 0.24, interior: 0.12 });
    const wall = walls.find(w => w.sources[0].edge === 3);
    assert.ok(wall);
    // what is left of it before the opening, which starts at its end: corners enough, but no width
    const before = clipAlong(wall.footprint, wall.a, [0, 1], -Infinity, 0);
    assert.ok(before.length >= 3);
    assert.ok(isSliver(before));
    // the wall after the opening is built, and so is a piece of a centimetre
    assert.ok(!isSliver(clipAlong(wall.footprint, wall.a, [0, 1], 0.155, Infinity)));
    assert.ok(!isSliver(clipAlong(wall.footprint, wall.a, [0, 1], 0, 0.01)));
});
