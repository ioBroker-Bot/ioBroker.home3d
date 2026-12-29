// Robot vacuums in the time travel (patch `robotTimeTravel` in tasks.ts). A position converted from the robot's own map
// (robot-map.ts) is no device: it comes as `hass.home3d_robots`, so the past showed the robot where it is now. Here it
// travels as an entity of its own, `home3d_robot.<plan>.<dock>`: fetched from the history of its state
// `home3d.0.robots.<project>.<plan>.<dock>`, replayed like the others and given back as `home3d_robots`. And the states
// of a robot in words (`read`), so that the numbers of a Dreame or Roborock make events and a trail too. Pure and tested.
import { robotKey } from './robot-map';

const PREFIX = 'home3d_robot.';
const KEY = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
/** Positions closer to each other (s) are left out: a robot tells one every second or two, the replay runs 60 times faster. */
const STEP = 5;

interface StateLike {
    entity_id: string;
    state: string;
    attributes: Record<string, unknown>;
}
interface HassLike {
    states: Record<string, unknown>;
}
interface TrackLike {
    times: ArrayLike<number>;
    vals: Uint32Array;
    values: { s: string; a: Record<string, unknown> | null }[];
}
/** The states of a robot, one after another, in the words cleaning, returning, paused, docked … */
export type ReadRun = (states: string[]) => string[];
export type Robots = ReadonlyMap<string, ReadRun>;

/** The entity a robot's converted position travels as. */
export const robotPastId = (plan: string, dock: string): string => PREFIX + robotKey(plan, dock);

/** The key of `home3d_robots` in such an entity's ID; null for every other entity. */
export function robotPastKey(id: string): string | null {
    const key = id.startsWith(PREFIX) ? id.slice(PREFIX.length) : '';
    return KEY.test(key) ? key : null;
}

/** The live object with the positions of the wanted robots as entities. */
export function withRobots<H extends HassLike>(hass: H, ids: readonly string[]): H {
    const wanted = ids.filter(id => robotPastKey(id));
    if (!wanted.length) {
        return hass;
    }
    const live = (hass as { home3d_robots?: Record<string, string> }).home3d_robots ?? {};
    const states: Record<string, unknown> = { ...hass.states };
    for (const id of wanted) {
        const state: StateLike = { entity_id: id, state: live[robotPastKey(id)!] ?? 'unknown', attributes: {} };
        states[id] = state;
    }
    return { ...hass, states };
}

/** `home3d_robots` of the replayed states: the same object as `before` while no robot moved (the 3D view compares it). */
export function robotsOf(
    states: Record<string, { state: string } | undefined>,
    before: Record<string, string> | undefined,
): Record<string, string> {
    const out: Record<string, string> = {};
    for (const id in states) {
        const key = id.startsWith(PREFIX) ? robotPastKey(id) : null;
        const state = states[id]?.state;
        if (key && state?.startsWith('{')) {
            out[key] = state;
        }
    }
    const keys = Object.keys(out);
    return before && keys.length === Object.keys(before).length && keys.every(k => before[k] === out[k]) ? before : out;
}

/** Fewer rows of a position: one every few seconds, always the last and where the position begins or ends. */
export function thinPositions<R extends { s: string; lu: number }>(rows: readonly R[]): R[] {
    const out: R[] = [];
    rows.forEach((r, i) => {
        const last = out.at(-1);
        if (!last || i === rows.length - 1 || !r.s !== !last.s || r.lu - last.lu >= STEP) {
            out.push(r);
        }
    });
    return out;
}

const read = new WeakMap<object, { rows: number; track: unknown }>();

/** A robot's track with its states in words; another entity's track as it is. */
export function robotTrack<T extends TrackLike>(track: T | undefined, words: ReadRun | undefined): T | undefined {
    if (!track || !words) {
        return track;
    }
    // asked on every tick; live rows are added to the same track
    const known = read.get(track);
    if (known?.rows === track.times.length) {
        return known.track as T;
    }
    const rows = Array.from(track.vals, k => track.values[k]);
    const said = words(rows.map(v => v.s));
    const out = {
        ...track,
        vals: Uint32Array.from(rows, (_, i) => i),
        values: rows.map((v, i) => ({ s: said[i], a: v.a })),
    };
    read.set(track, { rows: track.times.length, track: out });
    return out;
}

/** The timeline with the robots' states in words, for the events. */
export function robotTimeline<T extends TrackLike, L extends { tracks: Map<string, T> }>(
    timeline: L,
    robots: Robots | undefined,
): L {
    if (!robots?.size) {
        return timeline;
    }
    const tracks = new Map(timeline.tracks);
    for (const [id, words] of robots) {
        const track = robotTrack(tracks.get(id), words);
        if (track) {
            tracks.set(id, track);
        }
    }
    return { ...timeline, tracks };
}
