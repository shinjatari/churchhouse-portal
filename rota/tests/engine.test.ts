import assert from 'node:assert/strict';
import { join } from 'node:path';
import test from 'node:test';
import { DEFAULT_CONFIG, unpaidBreakMinutes } from '../src/domain/config.ts';
import { ROLES, expandSkills } from '../src/domain/roles.ts';
import { absoluteMinutes, endMinutesFor, toMinutes, weekStartFor } from '../src/domain/time.ts';
import { longestConsecutiveRun } from '../src/engine/eligibility.ts';
import { generateRota } from '../src/engine/index.ts';
import { loadShiftTemplates, loadTeam } from '../src/engine/load.ts';
import type { Rota, StaffMember } from '../src/domain/types.ts';

const DATA = join(import.meta.dirname, '../data');
const team: StaffMember[] = loadTeam(join(DATA, 'team.json'));
const templates = loadShiftTemplates(join(DATA, 'shifts.json'));
const WEEK = '2026-08-24';

function build(): Rota {
  return generateRota({ weekStart: WEEK, team, templates, generatedAt: '2026-08-24T00:00:00.000Z' });
}
const rota = build();
const byId = new Map(team.map((s) => [s.id, s]));

test('time: a shift ending after midnight lands on the next day', () => {
  assert.equal(endMinutesFor('16:00', '00:00'), 1440);
  assert.equal(endMinutesFor('20:00', '02:00'), 1560);
  assert.equal(endMinutesFor('09:00', '17:00'), 1020);
  assert.equal(toMinutes('24:00'), 1440);
});

test('time: any day in the week resolves to its Monday', () => {
  assert.equal(weekStartFor('2026-08-24'), '2026-08-24');
  assert.equal(weekStartFor('2026-08-30'), '2026-08-24');
  assert.equal(weekStartFor('2026-08-31'), '2026-08-31');
});

test('time: consecutive runs are counted across date gaps', () => {
  assert.equal(longestConsecutiveRun(['2026-08-24', '2026-08-25', '2026-08-26']), 3);
  assert.equal(longestConsecutiveRun(['2026-08-24', '2026-08-26', '2026-08-27']), 2);
  assert.equal(longestConsecutiveRun([]), 0);
});

test('breaks: unpaid time steps up with shift length', () => {
  assert.equal(unpaidBreakMinutes(5, DEFAULT_CONFIG), 0);
  assert.equal(unpaidBreakMinutes(8, DEFAULT_CONFIG), 30);
  assert.equal(unpaidBreakMinutes(10, DEFAULT_CONFIG), 60);
});

test('skills: a kitchen pack covers head chef down to potwash', () => {
  const skills = expandSkills(['KITCHEN_ALL']);
  assert.ok(skills.includes('HEAD_CHEF'));
  assert.ok(skills.includes('KITCHEN_PORTER'));
  assert.equal(new Set(skills).size, skills.length, 'packs must not duplicate roles');
});

test('skills: an unknown role or pack is rejected at load time', () => {
  assert.throws(() => expandSkills(['NOT_A_ROLE']), /Unknown skill or skill pack/);
});

test('rota: nobody works two shifts on the same day', () => {
  const seen = new Set<string>();
  for (const a of rota.assignments) {
    const key = `${a.staffId}:${a.date}`;
    assert.ok(!seen.has(key), `${a.staffName} is double-shifted on ${a.date}`);
    seen.add(key);
  }
});

test('rota: everyone gets at least 11 hours between shifts', () => {
  for (const staff of team) {
    const shifts = rota.assignments
      .filter((a) => a.staffId === staff.id)
      .sort((a, b) => absoluteMinutes(WEEK, a.date, a.startMinutes) - absoluteMinutes(WEEK, b.date, b.startMinutes));

    for (let i = 1; i < shifts.length; i += 1) {
      const rest =
        (absoluteMinutes(WEEK, shifts[i].date, shifts[i].startMinutes) -
          absoluteMinutes(WEEK, shifts[i - 1].date, shifts[i - 1].endMinutes)) / 60;
      assert.ok(rest >= 11, `${staff.name} only gets ${rest.toFixed(1)}h rest before ${shifts[i].date}`);
    }
  }
});

test('rota: nobody exceeds 48 hours, their contract cap, or their day limit', () => {
  for (const row of rota.summary.byStaff) {
    const staff = byId.get(row.staffId)!;
    assert.ok(row.paidHours <= 48, `${row.staffName} is on ${row.paidHours}h`);
    assert.ok(row.paidHours <= staff.contract.maxHours, `${row.staffName} exceeds their contract cap`);
    assert.ok(row.daysWorked <= staff.contract.maxDaysPerWeek, `${row.staffName} works too many days`);
  }
});

test('rota: nobody is rostered into a role they are not signed off for', () => {
  for (const a of rota.assignments) {
    const staff = byId.get(a.staffId)!;
    assert.ok(staff.skills.includes(a.role), `${a.staffName} is not signed off as ${a.roleLabel}`);
  }
});

test('rota: Maria only ever runs food or collects glasses', () => {
  const roles = new Set(rota.assignments.filter((a) => a.staffId === 'maria').map((a) => a.role));
  for (const roleCode of roles) assert.ok(['FOOD_RUNNER', 'GLASS_COLLECTOR'].includes(roleCode));
});

test('rota: Lakpa only ever runs food, hosts or waits on', () => {
  const roles = new Set(rota.assignments.filter((a) => a.staffId === 'lakpa').map((a) => a.role));
  for (const roleCode of roles) assert.ok(['FOOD_RUNNER', 'HOST', 'WAITER'].includes(roleCode));
});

test('rota: certification gates the door — only the SIA badge works security', () => {
  for (const a of rota.assignments.filter((x) => x.role === 'SECURITY')) {
    assert.ok(byId.get(a.staffId)!.certifications.includes('SIA'), `${a.staffName} has no SIA badge`);
  }
});

test('rota: declared availability is never overridden', () => {
  for (const a of rota.assignments) {
    const { availability } = byId.get(a.staffId)!;
    assert.ok(!availability.unavailableDays.includes(a.day), `${a.staffName} cannot work ${a.day}`);
    assert.ok(!availability.timeOff.includes(a.date), `${a.staffName} is booked off on ${a.date}`);
    if (availability.onlyDays) {
      assert.ok(availability.onlyDays.includes(a.day), `${a.staffName} only works ${availability.onlyDays.join('/')}`);
    }
  }
});

test('rota: Christopher never appears on a Tuesday and John never on a weekday', () => {
  assert.equal(rota.assignments.filter((a) => a.staffId === 'christopher' && a.day === 'TUE').length, 0);
  assert.equal(rota.assignments.filter((a) => a.staffId === 'john' && !['SAT', 'SUN'].includes(a.day)).length, 0);
});

test('rota: every shift with people on it has a manager on site', () => {
  const unmanaged = rota.violations.filter((v) => v.code === 'NO_MANAGER_ON_SHIFT');
  assert.deepEqual(unmanaged, [], `unmanaged shifts: ${unmanaged.map((v) => v.detail).join(', ')}`);
});

test('rota: every gap explains itself', () => {
  for (const gap of rota.gaps) {
    assert.ok(gap.rejections.length > 0, 'a gap must record why each person was ruled out');
    assert.equal(gap.rejections.length + 0, gap.rejections.length);
  }
});

test('rota: the same inputs always produce the same rota', () => {
  const again = build();
  assert.deepEqual(again.assignments, rota.assignments);
  assert.equal(again.summary.totalCost, rota.summary.totalCost);
});

test('rota: cost is paid hours times rate, and breaks are unpaid', () => {
  for (const a of rota.assignments) {
    assert.ok(a.paidHours <= a.grossHours);
    assert.equal(Math.round(a.paidHours * a.hourlyRate * 100) / 100, a.cost);
    assert.equal(a.hourlyRate, byId.get(a.staffId)!.hourlyRate ?? ROLES[a.role].defaultHourlyRate);
  }
  const total = Math.round(rota.assignments.reduce((sum, a) => sum + a.cost, 0) * 100) / 100;
  assert.equal(total, rota.summary.totalCost);
});

test('rota: a thinner team produces gaps rather than rule breaches', () => {
  const skeleton = team.filter((s) => ['joey', 'oli', 'maria'].includes(s.id));
  const thin = generateRota({ weekStart: WEEK, team: skeleton, templates, generatedAt: '2026-08-24T00:00:00.000Z' });

  assert.ok(thin.gaps.length > 0, 'a three-person team cannot cover the week');
  const hardBreaches = thin.violations.filter(
    (v) => v.severity === 'BREACH' && v.code !== 'UNFILLED_REQUIRED_SLOT',
  );
  assert.deepEqual(hardBreaches, [], 'the engine must never break a rule to fill a shift');
});
