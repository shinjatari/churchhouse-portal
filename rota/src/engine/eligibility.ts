import { ROLES, missingCertifications, role } from '../domain/roles.ts';
import { absoluteMinutes, toMinutes } from '../domain/time.ts';
import type {
  Candidate, Rejection, RejectionCode, RotaConfig, Slot, StaffMember,
} from '../domain/types.ts';
import { costShift } from './cost.ts';
import type { ScheduleState, StaffState } from './state.ts';
import { stateFor } from './state.ts';

export type EligibilityResult =
  | { ok: true }
  | { ok: false; code: RejectionCode; detail: string };

const OK: EligibilityResult = { ok: true };

function no(code: RejectionCode, detail: string): EligibilityResult {
  return { ok: false, code, detail };
}

/**
 * The router's hard gate: may this person legally and contractually work this
 * slot, given everything already on the rota?
 *
 * Checks run cheapest-and-most-explanatory first so the rejection a manager
 * sees is the most useful one ("not signed off" beats "would breach 48 hours").
 */
export function checkEligibility(
  staff: StaffMember,
  slot: Slot,
  state: ScheduleState,
  config: RotaConfig,
): EligibilityResult {
  const entry = stateFor(state, staff.id);

  if (!staff.skills.includes(slot.role)) {
    return no('NO_SKILL', `not signed off as ${role(slot.role).label}`);
  }

  const missing = missingCertifications(staff.certifications, slot.role);
  if (missing.length > 0) {
    return no('MISSING_CERTIFICATION', `missing ${missing.join(', ')}`);
  }

  const { availability } = staff;
  if (availability.timeOff.includes(slot.date)) {
    return no('TIME_OFF', `booked off on ${slot.date}`);
  }
  if (availability.onlyDays && !availability.onlyDays.includes(slot.day)) {
    return no('OUTSIDE_ALLOWED_DAYS', `only works ${availability.onlyDays.join('/')}`);
  }
  if (availability.unavailableDays.includes(slot.day)) {
    return no('DAY_UNAVAILABLE', `cannot work ${slot.day}`);
  }
  if (availability.earliestStart && slot.startMinutes < toMinutes(availability.earliestStart)) {
    return no('EARLIEST_START', `cannot start before ${availability.earliestStart}`);
  }
  if (availability.latestEnd && slot.endMinutes > toMinutes(availability.latestEnd)) {
    return no('LATEST_END', `cannot work past ${availability.latestEnd}`);
  }

  if (slot.requiresKeyHolder && !staff.skills.some((s) => ROLES[s].canKeyHold)) {
    return no('NOT_KEY_HOLDER', 'not a key holder');
  }

  if (entry.assignments.some((a) => a.slotId === slot.id)) {
    return no('ALREADY_ON_SLOT', 'already on this slot');
  }

  const sameDay = entry.assignments.filter((a) => a.date === slot.date);
  if (config.forbidDoubleShifts && sameDay.length > 0) {
    return no('DOUBLE_SHIFT', `already on ${sameDay[0].roleLabel} ${sameDay[0].start}-${sameDay[0].end} that day`);
  }

  const restCheck = restViolation(entry, slot, state.weekStart, config);
  if (restCheck) return restCheck;

  const dates = new Set(entry.datesWorked);
  if (!dates.has(slot.date)) {
    if (dates.size + 1 > staff.contract.maxDaysPerWeek) {
      return no('MAX_DAYS_PER_WEEK', `already on ${dates.size} days (max ${staff.contract.maxDaysPerWeek})`);
    }
    dates.add(slot.date);
    const run = longestConsecutiveRun([...dates]);
    if (run > staff.contract.maxConsecutiveDays) {
      return no('MAX_CONSECUTIVE_DAYS', `would make ${run} days in a row (max ${staff.contract.maxConsecutiveDays})`);
    }
  }

  const projected = entry.paidHours + costShift(staff, slot, config).paidHours;
  if (projected > config.legalMaxWeeklyHours) {
    return no('LEGAL_MAX_HOURS', `would reach ${projected.toFixed(1)}h (legal cap ${config.legalMaxWeeklyHours}h)`);
  }
  if (projected > staff.contract.maxHours) {
    return no('CONTRACT_MAX_HOURS', `would reach ${projected.toFixed(1)}h (contract cap ${staff.contract.maxHours}h)`);
  }

  return OK;
}

/** Overlap or under-11-hours turnaround against anything already rostered. */
function restViolation(
  entry: StaffState,
  slot: Slot,
  weekStart: string,
  config: RotaConfig,
): EligibilityResult | null {
  const start = absoluteMinutes(weekStart, slot.date, slot.startMinutes);
  const end = absoluteMinutes(weekStart, slot.date, slot.endMinutes);
  const minRest = config.minRestHours * 60;

  for (const existing of entry.assignments) {
    const otherStart = absoluteMinutes(weekStart, existing.date, existing.startMinutes);
    const otherEnd = absoluteMinutes(weekStart, existing.date, existing.endMinutes);

    if (start < otherEnd && otherStart < end) {
      return no('DOUBLE_SHIFT', `overlaps their ${existing.date} ${existing.start}-${existing.end}`);
    }
    const gap = start >= otherEnd ? start - otherEnd : otherStart - end;
    if (gap < minRest) {
      return no(
        'INSUFFICIENT_REST',
        `only ${(gap / 60).toFixed(1)}h rest around ${existing.date} ${existing.start}-${existing.end} (min ${config.minRestHours}h)`,
      );
    }
  }
  return null;
}

/** Smallest turnaround, in hours, between this slot and everything rostered. */
export function tightestRestHours(
  entry: StaffState,
  slot: Slot,
  weekStart: string,
): number {
  const start = absoluteMinutes(weekStart, slot.date, slot.startMinutes);
  const end = absoluteMinutes(weekStart, slot.date, slot.endMinutes);
  let tightest = Number.POSITIVE_INFINITY;

  for (const existing of entry.assignments) {
    const otherStart = absoluteMinutes(weekStart, existing.date, existing.startMinutes);
    const otherEnd = absoluteMinutes(weekStart, existing.date, existing.endMinutes);
    const gap = start >= otherEnd ? start - otherEnd : otherStart - end;
    tightest = Math.min(tightest, gap / 60);
  }
  return tightest;
}

export function longestConsecutiveRun(dates: string[]): number {
  const sorted = [...dates].sort();
  let best = 0;
  let run = 0;
  let previous: number | null = null;

  for (const date of sorted) {
    const dayNumber = Math.round(Date.parse(`${date}T00:00:00Z`) / 86_400_000);
    run = previous !== null && dayNumber === previous + 1 ? run + 1 : 1;
    previous = dayNumber;
    best = Math.max(best, run);
  }
  return best;
}

/** Highest grade this person holds within a department — used to spot overkill. */
export function highestGradeIn(staff: StaffMember, department: string): number {
  return staff.skills
    .map((code) => ROLES[code])
    .filter((definition) => definition.department === department)
    .reduce((max, definition) => Math.max(max, definition.grade), 0);
}

export interface ScoreWeights {
  utilisation: number;
  gradeWaste: number;
  primaryRoleBonus: number;
  flexibility: number;
  tightRest: number;
  bandPreference: number;
  seniorityOnCritical: number;
  shiftCount: number;
  weekendLoad: number;
}

export const DEFAULT_WEIGHTS: ScoreWeights = {
  utilisation: 100,
  gradeWaste: 0.6,
  primaryRoleBonus: 12,
  flexibility: 2.5,
  tightRest: 10,
  bandPreference: 8,
  seniorityOnCritical: 0.08,
  shiftCount: 3,
  weekendLoad: 4,
};

/**
 * Soft preferences, as a single score where lower is better.
 *
 * The two that do most of the work: `utilisation` pulls hours towards each
 * person's contracted target, and `flexibility` holds the all-rounders back so
 * they are still free when a hard-to-fill slot comes up later in the pass.
 */
export function scoreCandidate(
  staff: StaffMember,
  slot: Slot,
  state: ScheduleState,
  config: RotaConfig,
  weights: ScoreWeights = DEFAULT_WEIGHTS,
): { score: number; rationale: string } {
  const entry = stateFor(state, staff.id);
  const reasons: string[] = [];
  let score = 0;

  const projected = entry.paidHours + costShift(staff, slot, config).paidHours;
  const utilisation = projected / Math.max(staff.contract.targetHours, 1);
  score += utilisation * weights.utilisation;
  if (utilisation < 0.75) reasons.push('below contracted hours');

  const gradeWaste = Math.max(0, highestGradeIn(staff, ROLES[slot.role].department) - ROLES[slot.role].grade);
  score += gradeWaste * weights.gradeWaste;

  if (staff.primaryRole === slot.role) {
    score -= weights.primaryRoleBonus;
    reasons.push('primary role');
  }

  score += staff.skills.length * weights.flexibility;
  if (staff.skills.length <= 3) reasons.push('specialist');

  const rest = tightestRestHours(entry, slot, state.weekStart);
  if (Number.isFinite(rest) && rest < config.comfortableRestHours) {
    score += weights.tightRest;
  }

  if (staff.preferredBands.includes(slot.band)) {
    score -= weights.bandPreference;
    reasons.push('preferred shift');
  }

  if (slot.priority === 'CRITICAL') {
    score -= staff.seniority * weights.seniorityOnCritical;
    if (staff.seniority >= 70) reasons.push('senior cover');
  }

  score += entry.assignments.length * weights.shiftCount;
  if (slot.day === 'SAT' || slot.day === 'SUN') score += entry.weekendShifts * weights.weekendLoad;

  return {
    score,
    rationale: reasons.length > 0 ? reasons.join(', ') : 'best available fit',
  };
}

export interface RoutingResult {
  candidates: Candidate[];
  rejections: Rejection[];
}

/**
 * The router. Returns everyone who can work the slot, best first, alongside a
 * reason for each person who cannot — so an empty result always explains itself.
 */
export function routeSlot(
  slot: Slot,
  team: StaffMember[],
  state: ScheduleState,
  config: RotaConfig,
  weights?: ScoreWeights,
): RoutingResult {
  const candidates: Candidate[] = [];
  const rejections: Rejection[] = [];

  for (const staff of team) {
    const eligibility = checkEligibility(staff, slot, state, config);
    if (!eligibility.ok) {
      rejections.push({
        staffId: staff.id,
        staffName: staff.name,
        code: eligibility.code,
        detail: eligibility.detail,
      });
      continue;
    }
    const { score, rationale } = scoreCandidate(staff, slot, state, config, weights);
    candidates.push({ staff, score, rationale });
  }

  candidates.sort((a, b) => a.score - b.score || a.staff.id.localeCompare(b.staff.id));
  return { candidates, rejections };
}
