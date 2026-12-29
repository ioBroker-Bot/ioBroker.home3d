import assert from 'node:assert/strict';
import test from 'node:test';
import { timeTravelHistory, type HistoryAccess } from '../frontend/history';
import { robotRun } from '../frontend/vendor-ext/device-cards';
import {
    robotPastId,
    robotPastKey,
    robotsOf,
    robotTimeline,
    robotTrack,
    thinPositions,
    withRobots,
} from '../frontend/vendor-ext/robot-past';
import { glideAt, glideTo } from '../frontend/vendor-ext/robot-position';

const dreame = { state: '', attributes: { iobroker_id: 'dreame.0.123.status.state' } };

test('a converted position travels as an entity and comes back as home3d_robots', () => {
    const id = robotPastId('main', 'f 1');
    assert.equal(id, 'home3d_robot.main.f_1');
    assert.equal(robotPastKey(id), 'main.f_1');
    for (const other of ['sensor.a', 'home3d_robot.main', 'home3d_robot.a.b.c', 'home3d_robot.a.*']) {
        assert.equal(robotPastKey(other), null, other);
    }
    const live = { states: { 'sensor.a': { state: '1' } }, home3d_robots: { 'main.f_1': '{"x":1,"z":2}' } };
    const hass = withRobots(live, ['sensor.a', id]);
    assert.equal((hass.states as Record<string, { state: string }>)[id].state, '{"x":1,"z":2}');
    assert.equal(id in live.states, false);
    // no robot with an aligned map: nothing is copied
    assert.equal(withRobots(live, ['sensor.a']), live);
    const then = robotsOf({ 'sensor.a': { state: '{' }, [id]: { state: '{"x":3,"z":2}' } }, undefined);
    assert.deepEqual(then, { 'main.f_1': '{"x":3,"z":2}' });
    assert.equal(robotsOf({ [id]: { state: '{"x":3,"z":2}' } }, then), then);
    // nothing recorded: no position, the robot drives its lanes
    assert.deepEqual(robotsOf({ [id]: { state: 'unknown' } }, then), {});
});

test("the numbers of a Dreame are read in words, washing in the middle of a run does not end it", () => {
    // charging, sweeping, washing, sweeping, returning, washing, drying, charged
    assert.deepEqual(robotRun(['6', '1', '9', '1', '5', '9', '8', '13'], dreame), [
        'docked',
        'cleaning',
        'paused',
        'cleaning',
        'returning',
        'paused',
        'docked',
        'docked',
    ]);
    // a station washing on its own is no run
    assert.deepEqual(robotRun(['6', '9', '6'], dreame), ['docked', 'docked', 'docked']);
    assert.deepEqual(robotRun(['8', '5', '15', '8'], { state: '', attributes: {} }), ['docked', 'cleaning', 'returning', 'docked']);
    assert.deepEqual(robotRun(['unavailable'], dreame), ['unavailable']);
});

test('the track of a robot in words, again after live rows', () => {
    const track = {
        id: 'sensor.r',
        times: [0, 1, 2],
        vals: Uint32Array.from([0, 1, 0]),
        values: [
            { s: '6', a: null },
            { s: '1', a: null },
        ],
    };
    const words = (s: string[]): string[] => robotRun(s, dreame);
    const said = robotTrack(track, words)!;
    assert.deepEqual(
        Array.from(said.vals, k => said.values[k].s),
        ['docked', 'cleaning', 'docked'],
    );
    assert.equal(robotTrack(track, words), said);
    assert.equal(robotTrack(track, undefined), track);
    track.times = [0, 1, 2, 3];
    track.vals = Uint32Array.from([0, 1, 0, 1]);
    assert.equal(robotTrack(track, words)!.values[3].s, 'cleaning');
    const timeline = { tracks: new Map([['sensor.r', track]]) };
    assert.equal(robotTimeline(timeline, new Map([['sensor.r', words]])).tracks.get('sensor.r')!.values[0].s, 'docked');
    assert.equal(timeline.tracks.get('sensor.r'), track);
});

test('positions are thinned, the last one and the gaps stay', () => {
    const rows = [0, 1, 4, 5, 6, 7, 20, 21].map(lu => ({ s: lu === 6 ? '' : `{${lu}`, lu }));
    assert.deepEqual(
        thinPositions(rows).map(r => r.lu),
        [0, 5, 6, 7, 20, 21],
    );
});

test('the history of a converted position is read like that of a device', async () => {
    const start = 1_700_000_000;
    const asked: string[] = [];
    const io: HistoryAccess = {
        getObjects: async () => ({}),
        defaultHistory: async () => 'history.0',
        getHistory: async (id, o) => {
            asked.push(id);
            return (o.count === 1 ? [] : [{ val: '{"x":1,"z":2}', ts: (start + 60) * 1000 }]) as ioBroker.GetHistoryResult;
        },
    };
    const id = robotPastId('main', 'f1');
    const state = 'home3d.0.robots.default.main.f1';
    const msg = { start_time: start, end_time: start + 900, entity_ids: [id] };
    const day = await timeTravelHistory(io, [{ entity_id: id, state }], msg, null);
    assert.deepEqual([...new Set(asked)], [state]);
    assert.deepEqual(day.entities[id], { t: [60], v: [0], tab: ['{"x":1,"z":2}'] });
});

test('in the time travel the robot drives ways it is too slow for live, but jumps far ones', () => {
    const spot = (x: number, past?: boolean) => ({ floorId: 'eg', pos: [x, 0] as [number, number], heading: null, past });
    const a = glideTo(null, spot(0, true), 0, 0);
    assert.equal(glideAt(glideTo(a, spot(2, true), 0, 300), 450).pos[0], 1);
    assert.equal(glideAt(glideTo(a, spot(2), 0, 300), 450).pos[0], 2);
    assert.equal(glideAt(glideTo(a, spot(9, true), 0, 300), 450).pos[0], 9);
});
