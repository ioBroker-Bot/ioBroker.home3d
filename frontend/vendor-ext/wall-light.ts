// Forms of the wall light (furniture type "lamp_wall", its field `variant`): the plate with a glowing shade as before,
// a light panel whose whole face glows, and a housing with a strip of light on its top and one below, of which only the
// light on the wall is seen. And the LED strip as a COB strip: one line of light without points, for accents.
// Pure (tasks.ts patches viewer3d.ts, lighting.ts and editor.ts to use it).

export type WallForm = '' | 'panel' | 'indirect';

/** The forms to choose from; '' is the shade. */
export const WALL_FORMS: readonly WallForm[] = ['', 'panel', 'indirect'];

/** The form of a wall light by its variant ('' for anything else). */
export function wallForm(variant: string | null | undefined): WallForm {
    return variant === 'panel' || variant === 'indirect' ? variant : '';
}

/** The housing of the indirect light: white, so it stands out from the wall by its shadow only. */
export const WALL_HOUSING = 0xeceae5;

/** A box of the model: across (x), from the wall (z, the wall at -d/2) and above the mount height (y), in metres. */
export interface WallBox {
    x0: number;
    x1: number;
    z0: number;
    z1: number;
    y0: number;
    y1: number;
    /** `shade`: glows in the colour of the light; `housing`: keeps its own colour. */
    part: 'shade' | 'housing';
}

/** How high the strips of the indirect light stand out of the housing. */
const STRIP = 0.003;

/** The boxes of a panel or an indirect light of this width, depth and height. */
export function wallLightBoxes(form: WallForm, w: number, d: number, h: number): WallBox[] {
    const x = w / 2;
    const z = d / 2;
    if (form === 'panel') {
        return [{ x0: -x, x1: x, z0: -z, z1: z, y0: 0, y1: h, part: 'shade' }];
    }
    if (form !== 'indirect') {
        return [];
    }
    // the strips lie in from the edges, so from the front only the housing is seen
    const mx = Math.min(0.01, w * 0.1);
    const mz = Math.min(0.01, d * 0.2);
    const strip = (y0: number, y1: number): WallBox => ({
        x0: -x + mx,
        x1: x - mx,
        z0: -z,
        z1: z - mz,
        y0,
        y1,
        part: 'shade',
    });
    return [{ x0: -x, x1: x, z0: -z, z1: z, y0: 0, y1: h, part: 'housing' }, strip(h, h + STRIP), strip(-STRIP, 0)];
}

/**
 * Share of the light an indirect wall light sends in a direction (dy = vertical part of the unit vector from the light
 * to a point): up and down along the wall, next to nothing level into the room.
 */
export function upDownShare(dy: number): number {
    return 0.05 + 0.95 * Math.abs(dy) ** 1.5;
}

/** An LED strip as a COB strip (its `variant`): it glows as one line and shows no points of light. */
export function cobStrip(variant: string | null | undefined): boolean {
    return variant === 'cob';
}
