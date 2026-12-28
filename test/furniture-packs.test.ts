import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { servedPacks, type FilePack } from '../frontend/furniture-packs';

const root = join(__dirname, '..');
const file = JSON.parse(readFileSync(join(root, 'frontend/public/packs/furniture.json'), 'utf8')) as {
    format: number;
    packs: (FilePack & { items: Record<string, unknown>[] })[];
};

/** The fields the 3D view's pack format knows (src-www/src/packs.ts). */
function fields(name: string): Set<string> {
    const src = readFileSync(join(root, 'src-www/src/packs.ts'), 'utf8');
    const from = src.slice(src.indexOf(`export interface ${name} {`));
    return new Set([...from.slice(0, from.indexOf('\n}')).matchAll(/^ {2}(\w+)\??:/gm)].map(m => m[1]));
}

test('the furniture that comes with the page: only what the 3D view can draw', () => {
    assert.equal(file.format, 1);
    const item = fields('PackItem');
    const part = fields('PackPart');
    assert.ok(item.has('parts') && part.has('shape'));
    const packIds = new Set<string>();
    const names = new Set<string>();
    let count = 0;
    for (const p of file.packs) {
        assert.match(p.id, /^home3d\.[a-z_]+$/);
        assert.ok(!packIds.has(p.id), p.id);
        packIds.add(p.id);
        assert.ok(p.name.de && p.name.en, p.id);
        assert.equal(p.publisher, 'ioBroker');
        const ids = new Set<string>();
        for (const it of p.items) {
            const where = `${p.id}:${String(it.id)}`;
            count++;
            assert.match(String(it.id), /^[a-z0-9_]+$/, where);
            assert.ok(!ids.has(String(it.id)), where);
            ids.add(String(it.id));
            for (const k of Object.keys(it)) {
                assert.ok(item.has(k), `${where}: ${k}`);
            }
            const name = it.name as Record<string, string>;
            assert.ok(name.de && name.en, where);
            // a piece is there once
            assert.ok(!names.has(name.de.toLowerCase()), `${where}: ${name.de}`);
            names.add(name.de.toLowerCase());
            const size = it.size as number[];
            assert.equal(size.length, 3, where);
            assert.ok(size.every(v => Number.isFinite(v) && v > 0), where);
            const parts = it.parts as Record<string, unknown>[];
            assert.ok(parts.length > 0 && parts.length <= 60, where);
            for (const q of parts) {
                assert.ok(['box', 'cyl', 'loft'].includes(String(q.shape)), where);
                for (const [k, v] of Object.entries(q)) {
                    assert.ok(part.has(k), `${where}: ${k}`);
                    if (typeof v === 'number') {
                        assert.ok(Number.isFinite(v), `${where}: ${k}`);
                    }
                }
                for (const k of ['x', 'z', 'w', 'd', 'y', 'h']) {
                    assert.equal(typeof q[k], 'number', `${where}: ${k}`);
                }
                assert.equal(typeof q.color, 'string', where);
            }
        }
    }
    assert.ok(count > 600, String(count));
});

test('no brand or product names in the furniture', () => {
    const text = JSON.stringify(file);
    for (const word of ['ikea', 'billy', 'kallax', 'malm', 'ektorp', 'vigour', 'tesla', 'model y', 'sonos', 'apple', 'bosch', 'miele', 'dyson']) {
        assert.ok(!text.toLowerCase().includes(word), word);
    }
});

test('the packs in the page\'s language', () => {
    const packs = servedPacks(file, 'de');
    assert.equal(packs.length, file.packs.length);
    assert.equal(packs.find(p => p.id === 'home3d.kitchen')?.name, 'Küche');
    assert.equal(servedPacks(file, 'en').find(p => p.id === 'home3d.kitchen')?.name, 'Kitchen');
    assert.equal(servedPacks(file, 'ru').find(p => p.id === 'home3d.kitchen')?.name, 'Kitchen');
    assert.equal(servedPacks(file, 'de-AT')[0].licensee, null);
    // the pieces keep their names by language for the 3D view
    assert.deepEqual(Object.keys(packs[0].items[0].name).sort(), ['de', 'en']);
    assert.deepEqual(servedPacks(null, 'de'), []);
    assert.deepEqual(servedPacks({ packs: 'x' }, 'de'), []);
    assert.deepEqual(servedPacks({ packs: [{ id: 'a' }, { id: 'b', name: {}, items: [] }] }, 'de').map(p => p.name), ['b']);
});

test('every part has a width, a depth and a height above 0: no box upside down', () => {
    const flat: string[] = [];
    for (const pack of file.packs) {
        for (const item of pack.items) {
            (item.parts as { w: number; d: number; h: number }[]).forEach((p, i) => {
                if (!(p.w > 0 && p.d > 0 && p.h > 0)) {
                    flat.push(`${pack.id}:${String(item.id)} part ${i}`);
                }
            });
        }
    }
    assert.deepEqual(flat, []);
});

test('no two parts share a face one can see: there they would flicker', () => {
    interface Part {
        shape: string;
        x: number;
        z: number;
        w: number;
        d: number;
        y: number;
        h: number;
        color: string;
        top?: string;
        axis?: string;
        rot?: number;
        glow?: boolean;
        screen?: boolean;
    }
    type Side = 'x0' | 'x1' | 'y0' | 'y1' | 'z0' | 'z1';
    type Faces = Record<Side, number> & { flat: Side[] };
    const EPS = 0.0004;
    /** The six sides of a part in metres and which of them are flat faces (none: turned, a loft). */
    const faces = (p: Part, [W, D, H]: number[]): Faces | null => {
        if (p.rot) {
            return null;
        }
        const y0 = p.y * H;
        const y1 = Math.min(H, (p.y + p.h) * H);
        if (p.shape === 'box') {
            const [x, z] = [p.x * W, p.z * D];
            const [w, d] = [(p.w * W) / 2, (p.d * D) / 2];
            return { x0: x - w, x1: x + w, y0, y1, z0: z - d, z1: z + d, flat: ['x0', 'x1', 'y0', 'y1', 'z0', 'z1'] };
        }
        if (p.shape !== 'cyl') {
            return null;
        }
        const axis = p.axis ?? 'y';
        if (axis === 'y') {
            const r = Math.min(p.w * W, p.d * D) / 2;
            return { x0: p.x * W - r, x1: p.x * W + r, y0, y1, z0: p.z * D - r, z1: p.z * D + r, flat: ['y0', 'y1'] };
        }
        if (axis === 'z') {
            const r = (p.w * W) / 2;
            const d = (p.d * D) / 2;
            return { x0: p.x * W - r, x1: p.x * W + r, y0, y1, z0: p.z * D - d, z1: p.z * D + d, flat: ['z0', 'z1'] };
        }
        const r = (p.d * D) / 2;
        const w = (p.w * W) / 2;
        return { x0: p.x * W - w, x1: p.x * W + w, y0, y1, z0: p.z * D - r, z1: p.z * D + r, flat: ['x0', 'x1'] };
    };
    const across: Record<string, [string, string]> = { x: ['y', 'z'], y: ['x', 'z'], z: ['x', 'y'] };
    const shared: string[] = [];
    for (const pack of file.packs) {
        for (const item of pack.items) {
            const size = item.size as number[];
            const parts = item.parts as Part[];
            const all = parts.map(p => faces(p, size));
            parts.forEach((p, i) => {
                parts.slice(i + 1).forEach((q, k) => {
                    const a = all[i];
                    const b = all[i + 1 + k];
                    const alike = p.color === q.color && (p.top ?? '') === (q.top ?? '') && !p.glow === !q.glow && !p.screen === !q.screen;
                    if (!a || !b || alike) {
                        return;
                    }
                    for (const f of a.flat.filter(s => b.flat.includes(s))) {
                        // never seen: the bottom on the floor, the back at the wall, the top at the ceiling
                        const hidden =
                            (f === 'y0' && a.y0 < EPS && item.mount !== 'wall' && item.mount !== 'ceiling') ||
                            (f === 'z0' && item.mount === 'wall' && a.z0 < -size[1] / 2 + EPS) ||
                            (f === 'y1' && item.mount === 'ceiling' && a.y1 > size[2] - EPS);
                        const overlap = across[f[0]].every(o => {
                            const [lo, hi] = [`${o}0` as Side, `${o}1` as Side];
                            return Math.min(a[hi], b[hi]) - Math.max(a[lo], b[lo]) > 0.003;
                        });
                        if (!hidden && overlap && Math.abs(a[f] - b[f]) < EPS) {
                            shared.push(`${pack.id}:${String(item.id)} ${f}`);
                        }
                    }
                });
            });
        }
    }
    assert.deepEqual([...new Set(shared)], []);
});
