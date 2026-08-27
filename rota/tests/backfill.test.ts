import assert from 'node:assert/strict';
import { join } from 'node:path';
import test from 'node:test';
import { DEFAULT_CONFIG } from '../src/domain/config.ts';
import { absoluteMinutes } from '../src/domain/time.ts';
import { findCover } from '../src/engine/backfill.ts';
import { checkEligibility } from '../src/engine/eligibility.ts';
import { generateRota } from '../src/engine/index.ts';
import { loadShiftTemplates, loadTeam } from '../src/engine/load.ts';
import { expandSlots } from '../src/engine/slots.ts';
import { toAssignment } from '../src/engine/scheduler.ts';
import { applyAssignment, createState } from '../src/engine/state.ts';
import type { RoleCode, ShiftTemplate, StaffMember } from '../src/domain/types.ts';

const DATA = join(import.meta.dirname, '../data');
const team = loadTeam(join(DATA, 'team.json'));
const templates = loadShiftTemplates(join(DATA, 'shifts.json'));
const WEEK = '2026-08-24';
const STAMP = '2026-08-24T00:00:00.000Z';
const rota = generateRota({ weekStart: WEEK, team, templates, generatedAt: STAMP });

function cover(absentId: string, dates?: string[]) {
  return findCover({ weekStart: WEEK, team, templates, assignments: rota.assignments, absentId, dates });
}

test('cover: only the absent person\'s shifts, and only in scope', () => {
  const report = cover('samir', ['2026-08-27']);
  assert.equal(report.dates.length, 1);
  for (const shift of report.shifts) {
    assert.equal(shift.assignment.staffId, 'samir');
    assert.equal(shift.assignment.date, '2026-08-27');
  }
});

test('cover: the absent person is never offered as their own replacement', () => {
  for (const id of ['samir', 'maria', 'lakpa', 'joey']) {
    const report = cover(id);
    for (const shift of report.shifts) {
      assert.ok(!shift.options.some((o) => o.staffId === id), `${id} was offered to cover themselves`);
    }
  }
});

test('cover: every option offered would actually be legal to roster', () => {
  for (const id of ['samir', 'maria', 'lakpa', 'oli', 'nef']) {
    const report = cover(id);
    const kept = rota.assignments.filter(
      (a) => !(a.staffId === id && report.dates.includes(a.date)),
    );
    const state = createState(WEEK, team);
    for (const assignment of kept) applyAssignment(state, assignment);

    for (const shift of report.shifts) {
      for (const option of shift.options) {
        const staff = team.find((s) => s.id === option.staffId)!;
        const result = checkEligibility(staff, shift.slot, state, DEFAULT_CONFIG);
        assert.ok(result.ok, `${option.staffName} was offered for ${shift.slot.id} but is not eligible`);
      }
    }
  }
});

test('cover: somebody not rostered that day has nothing to cover', () => {
  const report = cover('john', ['2026-08-25']); // John works weekends only
  assert.deepEqual(report.shifts, []);
  assert.deepEqual(report.suggestion, []);
});

test('cover: an unknown staff id is rejected', () => {
  assert.throws(() => cover('nobody-by-that-name'), /Unknown staff id/);
});

test('cover: losing the only SIA badge leaves the door with nobody', () => {
  const report = cover('ali');
  assert.ok(report.shifts.length > 0, 'Ali works the door on Friday and Saturday');
  for (const shift of report.shifts) {
    assert.equal(shift.options.length, 0);
    assert.ok(shift.blocked.every((r) => r.code === 'NO_SKILL'), 'nobody else is signed off for the door');
  }
  assert.equal(report.unresolved.length, report.shifts.length);
});

// Two day shifts far enough apart that one person can legally work both.
const TWO_DAYS: ShiftTemplate[] = [
  {
    id: 'MON_DAY', label: 'Monday Day', band: 'MORNING', department: 'FLOOR',
    start: '09:00', end: '17:00', days: ['MON'], requiresKeyHolder: false,
    demand: [{ role: 'FOOD_RUNNER', min: 1, max: 1, priority: 'CRITICAL' }],
  },
  {
    id: 'WED_DAY', label: 'Wednesday Day', band: 'MORNING', department: 'FLOOR',
    start: '09:00', end: '17:00', days: ['WED'], requiresKeyHolder: false,
    demand: [{ role: 'FOOD_RUNNER', min: 1, max: 1, priority: 'CRITICAL' }],
  },
];

function runner(id: string, overrides: Partial<StaffMember> = {}): StaffMember {
  return {
    id, name: id.toUpperCase(), homeDepartment: 'FLOOR', seniority: 10,
    skills: ['FOOD_RUNNER'] as RoleCode[], primaryRole: 'FOOD_RUNNER', certifications: [],
    contract: { type: 'FULL_TIME', targetHours: 40, maxHours: 48, maxDaysPerWeek: 5, maxConsecutiveDays: 5 },
    availability: { unavailableDays: [], onlyDays: null, earliestStart: null, latestEnd: null, timeOff: [] },
    preferredBands: [], hourlyRate: null,
    ...overrides,
  };
}

/** Puts `staff` on every slot the templates produce, bypassing the scheduler. */
function rosterAllOnto(staff: StaffMember, shiftTemplates: ShiftTemplate[]) {
  return expandSlots(WEEK, shiftTemplates).map((slot) =>
    toAssignment(staff, slot, DEFAULT_CONFIG, 'fixture'),
  );
}

test('cover: the ring-round list respects a cap that the per-shift lists cannot see', () => {
  // Each shift is 7.5 paid hours. PARTTIME can afford one of them, not both.
  const absent = runner('absent');
  const partTime = runner('parttime', {
    contract: { type: 'PART_TIME', targetHours: 8, maxHours: 10, maxDaysPerWeek: 5, maxConsecutiveDays: 5 },
  });
  const crew = [absent, partTime];
  const assignments = rosterAllOnto(absent, TWO_DAYS);
  assert.equal(assignments.length, 2, 'setup: the absent runner holds both days');

  const report = findCover({
    weekStart: WEEK, team: crew, templates: TWO_DAYS, assignments, absentId: 'absent',
  });

  // Judged on its own, PARTTIME is a valid option for each shift.
  assert.equal(report.shifts.length, 2);
  for (const shift of report.shifts) {
    assert.deepEqual(shift.options.map((o) => o.staffId), ['parttime']);
  }

  // Taken together they would breach the 10h cap, so only one is suggested.
  assert.equal(report.suggestion.length, 1, 'the second shift would push them over their cap');
  assert.deepEqual(report.suggestion.map((p) => p.staffId), ['parttime']);
  assert.equal(report.unresolved.length, 1);
});

test('cover: a suggested set never double-books anyone on one day', () => {
  for (const id of ['samir', 'maria', 'lakpa', 'oli', 'joey', 'nef']) {
    const report = cover(id);
    const seen = new Set<string>();
    for (const pick of report.suggestion) {
      const shift = report.shifts.find((s) => s.slot.id === pick.slotId)!;
      const key = `${pick.staffId}:${shift.slot.date}`;
      assert.ok(!seen.has(key), `${pick.staffName} was suggested twice on ${shift.slot.date}`);
      seen.add(key);
    }
  }
});

test('cover: projected hours account for the shift being taken on', () => {
  const absent = runner('absent');
  const spare = runner('spare');
  const assignments = rosterAllOnto(absent, TWO_DAYS);

  const report = findCover({
    weekStart: WEEK, team: [absent, spare], templates: TWO_DAYS, assignments, absentId: 'absent',
  });

  const first = report.shifts[0];
  const option = first.options.find((o) => o.staffId === 'spare')!;
  assert.equal(option.projectedHours, first.assignment.paidHours, 'spare starts the week empty');
  assert.equal(option.maxHours, 48);
  assert.ok(option.notes.includes('not yet on the rota this week'));
});

test('cover: every slot offered still exists in the week it claims to', () => {
  const ids = new Set(expandSlots(WEEK, templates).map((slot) => slot.id));
  for (const id of ['samir', 'maria', 'ali']) {
    for (const shift of cover(id).shifts) assert.ok(ids.has(shift.slot.id), `stale slot ${shift.slot.id}`);
  }
});

test('cover: shifts come back in the order a manager would work through them', () => {
  const report = cover('lakpa');
  for (let i = 1; i < report.shifts.length; i += 1) {
    const previous = report.shifts[i - 1].assignment;
    const current = report.shifts[i].assignment;
    assert.ok(
      absoluteMinutes(WEEK, previous.date, previous.startMinutes) <=
        absoluteMinutes(WEEK, current.date, current.startMinutes),
      'shifts must be listed in chronological order',
    );
  }
});
