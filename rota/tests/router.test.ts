import assert from 'node:assert/strict';
import { join } from 'node:path';
import test from 'node:test';
import { DEFAULT_CONFIG } from '../src/domain/config.ts';
import { ROLES } from '../src/domain/roles.ts';
import { dayCodeOf, endMinutesFor, toMinutes } from '../src/domain/time.ts';
import { routeSlot } from '../src/engine/eligibility.ts';
import { generateRota } from '../src/engine/index.ts';
import { loadShiftTemplates, loadTeam } from '../src/engine/load.ts';
import { applyAssignment, createState } from '../src/engine/state.ts';
import type { RoleCode, Slot } from '../src/domain/types.ts';

const DATA = join(import.meta.dirname, '../data');
const team = loadTeam(join(DATA, 'team.json'));
const templates = loadShiftTemplates(join(DATA, 'shifts.json'));
const WEEK = '2026-08-24';
const rota = generateRota({ weekStart: WEEK, team, templates, generatedAt: '2026-08-24T00:00:00.000Z' });

/** The ad-hoc slot the router console builds from command-line arguments. */
function query(role: RoleCode, date = '2026-08-29', start = '16:00', end = '00:00'): Slot {
  return {
    id: `${date}:ROUTER_QUERY:${role}:1`,
    templateId: 'ROUTER_QUERY', templateLabel: 'Router query',
    band: 'EVENING', department: ROLES[role].department, role, date, day: dayCodeOf(date),
    start, end, startMinutes: toMinutes(start), endMinutes: endMinutesFor(start, end),
    priority: 'CRITICAL', required: true, requiresKeyHolder: false,
  };
}

function routeAgainstWeek(role: RoleCode) {
  const state = createState(WEEK, team);
  for (const assignment of rota.assignments) applyAssignment(state, assignment);
  return routeSlot(query(role), team, state, DEFAULT_CONFIG);
}

function routeFree(role: RoleCode) {
  return routeSlot(query(role), team, createState(WEEK, team), DEFAULT_CONFIG);
}

test('router: everyone is accounted for, as either a candidate or a rejection', () => {
  for (const role of ['BARTENDER', 'SECURITY', 'CHEF', 'WAITER'] as RoleCode[]) {
    for (const result of [routeFree(role), routeAgainstWeek(role)]) {
      assert.equal(result.candidates.length + result.rejections.length, team.length);
      const ids = [...result.candidates.map((c) => c.staff.id), ...result.rejections.map((r) => r.staffId)];
      assert.equal(new Set(ids).size, team.length, 'nobody appears twice or goes missing');
    }
  }
});

test('router: free capability matches the sign-off data exactly', () => {
  for (const role of ['BARTENDER', 'SECURITY', 'FOOD_RUNNER', 'KITCHEN_LEAD'] as RoleCode[]) {
    const able = team.filter((s) => s.skills.includes(role)).map((s) => s.id).sort();
    const routed = routeFree(role).candidates.map((c) => c.staff.id).sort();
    assert.deepEqual(routed, able, `free routing for ${role} should be exactly the signed-off list`);
  }
});

test('router: only the SIA badge can be routed to the door', () => {
  const result = routeFree('SECURITY');
  assert.deepEqual(result.candidates.map((c) => c.staff.id), ['ali']);
  assert.ok(result.rejections.every((r) => r.code === 'NO_SKILL'));
});

test('router: routing against a full week is never more permissive than free', () => {
  for (const role of ['BARTENDER', 'WAITER', 'CHEF', 'FOOD_RUNNER'] as RoleCode[]) {
    const free = new Set(routeFree(role).candidates.map((c) => c.staff.id));
    for (const candidate of routeAgainstWeek(role).candidates) {
      assert.ok(free.has(candidate.staff.id), `${candidate.staff.id} cannot appear only when already busy`);
    }
  }
});

test('router: existing commitments are what remove people, and they say so', () => {
  const busy = routeAgainstWeek('BARTENDER');
  assert.equal(busy.candidates.length, 0, 'the Saturday evening bar is fully committed');
  const codes = new Set(busy.rejections.map((r) => r.code));
  assert.ok(codes.has('DOUBLE_SHIFT') || codes.has('INSUFFICIENT_REST'), 'blocked by real commitments');
  for (const rejection of busy.rejections) {
    assert.ok(rejection.detail.length > 0, `${rejection.staffName} was rejected without a reason`);
  }
});

test('router: a shift running past midnight is measured on the right day', () => {
  const overnight = query('BARTENDER', '2026-08-29', '20:00', '02:00');
  assert.equal(overnight.endMinutes, 26 * 60, '02:00 after a 20:00 start is the next day');
  assert.ok(overnight.endMinutes > overnight.startMinutes);
});

test('router: an impossible window is refused rather than silently filled', () => {
  // Ali cannot start before 16:00, so a lunchtime door shift has nobody.
  const lunchtime = query('SECURITY', '2026-08-29', '11:00', '15:00');
  const result = routeSlot(lunchtime, team, createState(WEEK, team), DEFAULT_CONFIG);
  assert.equal(result.candidates.length, 0);
  const ali = result.rejections.find((r) => r.staffId === 'ali');
  assert.equal(ali?.code, 'EARLIEST_START');
});

test('router: ranking is deterministic', () => {
  const first = routeFree('BARTENDER').candidates.map((c) => c.staff.id);
  const second = routeFree('BARTENDER').candidates.map((c) => c.staff.id);
  assert.deepEqual(first, second);
  assert.ok(first.length > 1, 'this only means something with a real ranking to compare');
});
