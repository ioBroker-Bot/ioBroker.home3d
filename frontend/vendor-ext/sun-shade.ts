// The house's own shade on its windows: the roof with its eaves, the walls of other parts of the house and the slabs of
// its balconies keep the sun
// from a pane, wholly or in part, so the patch of sunlight in the room is cut where the shade lies on the glass.
// Rays are tested with the sun hours' `blocked` (sun-hours.ts). No trees, no houses of the surroundings: the plan
// knows neither their real height nor the ground they stand on. Pure, no three.js (tasks.ts patches viewer3d.ts).

import { blocked, openRoom, prism, type Face, type Prism, type Shade, type WallHeightIn } from './sun-hours';

export type Vec2 = [number, number];
export type V3 = [number, number, number];

/** What is needed of a floor: its rooms and the footprints of its walls. */
export interface ShadeFloor {
    elevation: number;
    height: number;
    rooms: {
        points: Vec2[];
        outdoor?: boolean;
        ceiling_height?: number | null;
        wall_heights?: readonly WallHeightIn[] | null;
    }[];
    walls: { points: readonly Vec2[]; height?: number | null }[];
    /** The slabs of its balconies: their outline and the height of their top above the ground. */
    slabs?: { points: readonly Vec2[]; top: number }[];
}

/** How thick a balcony's slab is, and from which height above the ground it shades what is below it. */
const SLAB = 0.2;
const SLAB_FROM = 0.5;

/** Distance between two points of the glass that are tested (metres), and how many at most each way. */
const CELL = 0.1;
const MOST = 16;

/** What of the house casts shade: its rooms and walls as upright bodies, and the faces of its roof. */
export function houseShade(floors: readonly ShadeFloor[], faces: readonly Face[]): Shade {
    const prisms: Prism[] = [];
    const sorted = [...floors].sort((a, b) => a.elevation - b.elevation);
    sorted.forEach((floor, i) => {
        const next = sorted[i + 1];
        for (const room of floor.rooms) {
            if (room.outdoor || room.points.length < 3 || openRoom(room)) {
                continue;
            }
            const top = floor.elevation + (room.ceiling_height ?? floor.height);
            // under the roof the room ends at the roof, which is a face of its own: only up to the floor above
            if (next) {
                prisms.push(prism(room.points, floor.elevation, Math.max(top, next.elevation)));
            }
        }
        for (const w of floor.walls) {
            if (w.points.length >= 3) {
                const h = next ? (w.height ?? floor.height) : Math.min(w.height ?? floor.height, floor.height);
                prisms.push(prism([...w.points], floor.elevation, floor.elevation + h));
            }
        }
        // a balcony's slab shades the windows below it (its railing does not count)
        for (const b of floor.slabs ?? []) {
            if (b.points.length >= 3 && b.top > SLAB_FROM) {
                prisms.push(prism([...b.points], b.top - SLAB, b.top));
            }
        }
    });
    return { prisms, faces: [...faces], balls: [] };
}

/** The shade for a roof window: only the roof's faces, the rooms and walls are below it. */
export const roofShade = (shade: Shade): Shade => ({ prisms: [], faces: shade.faces, balls: [] });

/**
 * How much of the sun comes through each spot of a pane. `corners`: lower left, lower right, upper right, upper left,
 * just outside the glass, heights above the ground. true: all of it is in the sun, false: none; else the share at a
 * spot (u across, v up, both 0 … 1), soft over the distance between two tested points.
 */
export function paneLight(
    corners: readonly [V3, V3, V3, V3],
    toSun: V3,
    shade: Shade,
): boolean | ((u: number, v: number) => number) {
    if (toSun[1] <= 0) {
        return false;
    }
    if (!shade.prisms.length && !shade.faces.length && !shade.balls.length) {
        return true;
    }
    const [c0, c1, , c3] = corners;
    // only the bodies a ray from the pane can meet at all: seen from above, the rays of the four corners up to a
    // body's top span a box, and a body whose own box lies beside it is left out for every point of the pane
    const c2: V3 = [c1[0] + c3[0] - c0[0], c1[1] + c3[1] - c0[1], c1[2] + c3[2] - c0[2]];
    const ends = [c0, c1, c2, c3];
    const low = Math.min(...ends.map(c => c[1]));
    const prisms = shade.prisms.filter(pr => {
        if (pr.y1 <= low) {
            return false;
        }
        const t = (pr.y1 - low) / toSun[1];
        const xs = ends.flatMap(c => [c[0], c[0] + toSun[0] * t]);
        const zs = ends.flatMap(c => [c[2], c[2] + toSun[2] * t]);
        const [x0, z0, x1, z1] = pr.box;
        return Math.max(...xs) >= x0 && Math.min(...xs) <= x1 && Math.max(...zs) >= z0 && Math.min(...zs) <= z1;
    });
    if (!prisms.length && !shade.faces.length && !shade.balls.length) {
        return true;
    }
    // tree crowns are few and not sorted out by their box: all of them stay
    const near: Shade = { prisms, faces: shade.faces, balls: shade.balls };
    const len = (a: V3, b: V3): number => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const count = (l: number): number => Math.max(2, Math.min(MOST, Math.round(l / CELL)));
    const nu = count(len(c0, c1));
    const nv = count(len(c0, c3));
    const lit = new Uint8Array((nu + 1) * (nv + 1));
    let sum = 0;
    for (let j = 0; j <= nv; j++) {
        for (let i = 0; i <= nu; i++) {
            const u = i / nu;
            const v = j / nv;
            const p: V3 = [
                c0[0] + (c1[0] - c0[0]) * u + (c3[0] - c0[0]) * v,
                c0[1] + (c1[1] - c0[1]) * u + (c3[1] - c0[1]) * v,
                c0[2] + (c1[2] - c0[2]) * u + (c3[2] - c0[2]) * v,
            ];
            const on = blocked(p, toSun, near, false) ? 0 : 1;
            lit[j * (nu + 1) + i] = on;
            sum += on;
        }
    }
    if (sum === lit.length) {
        return true;
    }
    if (sum === 0) {
        return false;
    }
    const at = (i: number, j: number): number => lit[j * (nu + 1) + i];
    return (u: number, v: number): number => {
        const x = Math.min(nu, Math.max(0, u * nu));
        const y = Math.min(nv, Math.max(0, v * nv));
        const i = Math.min(nu - 1, Math.floor(x));
        const j = Math.min(nv - 1, Math.floor(y));
        const fx = x - i;
        const fy = y - j;
        return (
            at(i, j) * (1 - fx) * (1 - fy) +
            at(i + 1, j) * fx * (1 - fy) +
            at(i, j + 1) * (1 - fx) * fy +
            at(i + 1, j + 1) * fx * fy
        );
    };
}

/**
 * How much of a spot lies within a window that is no rectangle (a gable window's outline in its wall plane): 1 inside,
 * 0 outside, in between along the last `soft` metres before its edge. A hard edge would show as steps in the patch on
 * the floor, which is laid in cells.
 */
export function withinOutline(p: Vec2, outline: readonly Vec2[], soft = 0.1): number {
    let inside = false;
    let near = Infinity;
    for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
        const a = outline[i];
        const b = outline[j];
        if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) {
            inside = !inside;
        }
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const l2 = dx * dx + dy * dy;
        const t = l2 > 0 ? Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l2)) : 0;
        near = Math.min(near, Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t));
    }
    return inside ? Math.min(1, near / soft) : 0;
}
