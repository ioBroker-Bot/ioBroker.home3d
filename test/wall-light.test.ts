import assert from 'node:assert/strict';
import test from 'node:test';
import { cobStrip, upDownShare, wallForm, wallLightBoxes, WALL_FORMS } from '../frontend/vendor-ext/wall-light';

test('the form of a wall light: its variant, the shade for anything else', () => {
    assert.deepEqual(WALL_FORMS, ['', 'panel', 'indirect']);
    assert.equal(wallForm('panel'), 'panel');
    assert.equal(wallForm('indirect'), 'indirect');
    for (const v of [null, undefined, '', 'globe']) {
        assert.equal(wallForm(v), '');
    }
});

test('a panel is one glowing box of its own size', () => {
    assert.deepEqual(wallLightBoxes('panel', 1.2, 0.03, 0.3), [
        { x0: -0.6, x1: 0.6, z0: -0.015, z1: 0.015, y0: 0, y1: 0.3, part: 'shade' },
    ]);
    assert.deepEqual(wallLightBoxes('', 1.2, 0.03, 0.3), []);
});

test('an indirect light: a housing, a strip of light on it and one below, hidden from the front', () => {
    const [housing, top, bottom] = wallLightBoxes('indirect', 0.4, 0.05, 0.08);
    assert.equal(housing.part, 'housing');
    assert.deepEqual([housing.x0, housing.x1, housing.y0, housing.y1], [-0.2, 0.2, 0, 0.08]);
    for (const strip of [top, bottom]) {
        assert.equal(strip.part, 'shade');
        // inside the outline of the housing, seen from the front and from the side
        assert.ok(strip.x0 > housing.x0 && strip.x1 < housing.x1 && strip.z1 < housing.z1);
    }
    assert.ok(top.y0 >= housing.y1 && top.y1 > top.y0);
    assert.ok(bottom.y1 <= housing.y0 && bottom.y1 > bottom.y0);
});

test('an indirect light shines up and down, hardly level into the room', () => {
    assert.ok(upDownShare(0) < 0.1);
    assert.ok(upDownShare(1) > 0.95 && upDownShare(-1) > 0.95);
    assert.equal(upDownShare(0.5), upDownShare(-0.5));
    assert.ok(upDownShare(0.3) < upDownShare(0.6));
});

test('a COB strip is an LED strip of the variant "cob"', () => {
    assert.equal(cobStrip('cob'), true);
    for (const v of [null, undefined, '', 'panel']) {
        assert.equal(cobStrip(v), false);
    }
});
