import { DEFAULT_CONFIG } from '../domain/config.ts';
import { ROLES } from '../domain/roles.ts';
import { weekDates, weekStartFor } from '../domain/time.ts';
import type {
  Assignment, Rejection, RotaConfig, ShiftTemplate, Slot, StaffMember,
} from '../domain/types.ts';
import { costShift } from './cost.ts';
import { routeSlot, tightestRestHours } from './eligibility.ts';
import { expandSlots } from './slots.ts';
import { applyAssignment, createState, stateFor, type ScheduleState } from './state.ts';
import { toAssignment } from './scheduler.ts';

export interface CoverOption {
  staffId: string;
  staffName: string;
  score: number;
  rationale: string;
  /** Their weekly hours if they take this shift. */
  projectedHours: number;
  targetHours: number;
  maxHours: number;
  /** Things that are legal but worth a manager knowing before they ring round. */
  notes: string[];
}

export interface ShiftToCover {
  assignment: Assignment;
  slot: Slot;
  options: CoverOption[];
  blocked: Rejection[];
}

export interface CoverReport {
  weekStart: string;
  absent: StaffMember;
  dates: string[];
  shifts: ShiftToCover[];
  /** A mutually consistent set of picks — nobody double-booked across the gaps. */
  suggestion: { slotId: string; staffId: string; staffName: string }[];
  unresolved: string[];
}

export interface FindCoverOptions {
  weekStart: string;
  team: StaffMember[];
  templates: ShiftTemplate[];
  assignments: Assignment[];
  absentId: string;
  /** Dates the person is off. Defaults to the whole week. */
  dates?: string[];
  config?: RotaConfig;
  maxOptions?: number;
}

/**
 * Who can cover for someone who has dropped out.
 *
 * Rebuilds the week as it currently stands, takes the absent person's shifts
 * back out, then re-runs the router over just those slots. Because the rest of
 * the rota is still in place, every option returned already respects the hours,
 * rest and day limits everyone else is carrying.
 */
export function findCover(options: FindCoverOptions): CoverReport {
  const config = options.config ?? DEFAULT_CONFIG;
  const weekStart = weekStartFor(options.weekStart);
  const dates = options.dates ?? weekDates(weekStart);
  const maxOptions = options.maxOptions ?? 5;

  const absent = options.team.find((staff) => staff.id === options.absentId);
  if (!absent) throw new Error(`Unknown staff id: ${options.absentId}`);

  const dropped = options.assignments.filter(
    (a) => a.staffId === absent.id && dates.includes(a.date),
  );
  const remaining = options.assignments.filter((a) => !dropped.includes(a));

  const state = createState(weekStart, options.team);
  for (const assignment of remaining) applyAssignment(state, assignment);

  const slotsById = new Map(expandSlots(weekStart, options.templates).map((slot) => [slot.id, slot]));
  const pool = options.team.filter((staff) => staff.id !== absent.id);

  const shifts: ShiftToCover[] = [];
  for (const assignment of [...dropped].sort((a, b) => a.date.localeCompare(b.date) || a.startMinutes - b.startMinutes)) {
    const slot = slotsById.get(assignment.slotId);
    if (!slot) continue;

    const { candidates, rejections } = routeSlot(slot, pool, state, config);
    shifts.push({
      assignment,
      slot,
      options: candidates.slice(0, maxOptions).map((candidate) =>
        explainCandidate(candidate.staff, candidate.score, candidate.rationale, slot, state, config),
      ),
      blocked: rejections,
    });
  }

  const { suggestion, unresolved } = suggestSet(shifts, pool, state, config);
  return { weekStart, absent, dates, shifts, suggestion, unresolved };
}

/**
 * Turns a routed candidate into something a manager can act on: the hours it
 * would take them to, and anything legal-but-worth-knowing about the pick.
 */
export function explainCandidate(
  staff: StaffMember,
  score: number,
  rationale: string,
  slot: Slot,
  state: ScheduleState,
  config: RotaConfig,
): CoverOption {
  const entry = stateFor(state, staff.id);
  const projected = Math.round((entry.paidHours + costShift(staff, slot, config).paidHours) * 100) / 100;
  const notes: string[] = [];

  if (projected > staff.contract.targetHours) {
    notes.push(`takes them to ${projected}h, over their ${staff.contract.targetHours}h target`);
  }
  if (!entry.datesWorked.has(slot.date) && entry.datesWorked.size + 1 >= staff.contract.maxDaysPerWeek) {
    notes.push(`their ${entry.datesWorked.size + 1}${ordinal(entry.datesWorked.size + 1)} day this week`);
  }
  const rest = tightestRestHours(entry, slot, state.weekStart);
  if (Number.isFinite(rest) && rest < config.comfortableRestHours) {
    notes.push(`only ${rest.toFixed(1)}h turnaround`);
  }
  if (staff.primaryRole !== slot.role) {
    const usual = ROLES[staff.primaryRole];
    const asked = ROLES[slot.role];
    if (usual.department === asked.department && asked.grade > usual.grade) {
      notes.push(`a step up from ${usual.label}`);
    } else if (usual.department !== asked.department) {
      notes.push(`covering outside their usual ${usual.department.toLowerCase()} role`);
    }
  }
  if (entry.assignments.length === 0) notes.push('not yet on the rota this week');

  return {
    staffId: staff.id,
    staffName: staff.name,
    score: Math.round(score * 10) / 10,
    rationale,
    projectedHours: projected,
    targetHours: staff.contract.targetHours,
    maxHours: staff.contract.maxHours,
    notes,
  };
}

/**
 * A set of picks that works as a whole.
 *
 * Options are listed per shift against the same starting point, so the same
 * person can top more than one list. This walks the shifts in order and commits
 * each pick, so what comes back can actually be actioned in one go.
 */
function suggestSet(
  shifts: ShiftToCover[],
  pool: StaffMember[],
  state: ScheduleState,
  config: RotaConfig,
): { suggestion: CoverReport['suggestion']; unresolved: string[] } {
  const working = createState(state.weekStart, pool);
  for (const entry of state.byStaff.values()) {
    if (!working.byStaff.has(entry.staff.id)) continue;
    for (const assignment of entry.assignments) applyAssignment(working, assignment);
  }

  const suggestion: CoverReport['suggestion'] = [];
  const unresolved: string[] = [];

  for (const shift of shifts) {
    const { candidates } = routeSlot(shift.slot, pool, working, config);
    if (candidates.length === 0) {
      unresolved.push(shift.slot.id);
      continue;
    }
    const pick = candidates[0];
    applyAssignment(working, toAssignment(pick.staff, shift.slot, config, 'cover'));
    suggestion.push({ slotId: shift.slot.id, staffId: pick.staff.id, staffName: pick.staff.name });
  }
  return { suggestion, unresolved };
}

function ordinal(value: number): string {
  if (value % 100 >= 11 && value % 100 <= 13) return 'th';
  return ['th', 'st', 'nd', 'rd'][value % 10] ?? 'th';
}
