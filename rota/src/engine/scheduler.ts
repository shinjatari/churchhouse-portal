import { role } from '../domain/roles.ts';
import type {
  Assignment, DemandPriority, Gap, RotaConfig, Slot, StaffMember,
} from '../domain/types.ts';
import { costShift } from './cost.ts';
import { checkEligibility, routeSlot, type ScoreWeights } from './eligibility.ts';
import { applyAssignment, createState, removeAssignment, stateFor, type ScheduleState } from './state.ts';

const PRIORITY_RANK: Record<DemandPriority, number> = {
  CRITICAL: 0,
  HIGH: 1,
  STANDARD: 2,
  NICE_TO_HAVE: 3,
};

export interface ScheduleResult {
  state: ScheduleState;
  gaps: Gap[];
}

/**
 * Fills every required slot, then tops up optional cover with whatever
 * contracted capacity is left.
 *
 * Required slots are ordered hardest-first: the scarcer the pool of people
 * signed off for a role, the earlier it is filled, so the one SIA badge and the
 * two kitchen leads are placed before the all-rounders get used up elsewhere.
 */
export function buildSchedule(
  weekStart: string,
  team: StaffMember[],
  slots: Slot[],
  config: RotaConfig,
  weights?: ScoreWeights,
): ScheduleResult {
  const state = createState(weekStart, team);
  const scarcity = skillScarcity(team, slots);

  const required = slots.filter((slot) => slot.required).sort(orderBy(scarcity));
  const optional = slots.filter((slot) => !slot.required).sort(orderBy(scarcity));

  const gaps: Gap[] = [];

  for (const slot of required) {
    if (!assignBest(slot, team, state, config, weights)) {
      gaps.push({ slot, rejections: routeSlot(slot, team, state, config, weights).rejections });
    }
  }

  const slotsById = new Map(slots.map((slot) => [slot.id, slot]));
  repairGaps(gaps, team, state, config, slotsById, weights);

  for (const slot of optional) {
    assignBest(slot, team, state, config, weights, { onlyBelowTarget: true });
  }

  return { state, gaps: gaps.filter((gap) => !isFilled(gap.slot, state)) };
}

/** How many people are signed off for each role at all — the scarcity signal. */
function skillScarcity(team: StaffMember[], slots: Slot[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const slot of slots) {
    if (counts.has(slot.role)) continue;
    counts.set(slot.role, team.filter((staff) => staff.skills.includes(slot.role)).length);
  }
  return counts;
}

function orderBy(scarcity: Map<string, number>) {
  return (a: Slot, b: Slot): number =>
    PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] ||
    (scarcity.get(a.role) ?? 99) - (scarcity.get(b.role) ?? 99) ||
    a.date.localeCompare(b.date) ||
    a.startMinutes - b.startMinutes ||
    a.id.localeCompare(b.id);
}

function isFilled(slot: Slot, state: ScheduleState): boolean {
  for (const entry of state.byStaff.values()) {
    if (entry.assignments.some((a) => a.slotId === slot.id)) return true;
  }
  return false;
}

export function toAssignment(staff: StaffMember, slot: Slot, config: RotaConfig, rationale: string): Assignment {
  const costing = costShift(staff, slot, config);
  return {
    slotId: slot.id,
    staffId: staff.id,
    staffName: staff.name,
    role: slot.role,
    roleLabel: role(slot.role).label,
    date: slot.date,
    day: slot.day,
    start: slot.start,
    end: slot.end,
    startMinutes: slot.startMinutes,
    endMinutes: slot.endMinutes,
    grossHours: costing.grossHours,
    paidHours: costing.paidHours,
    hourlyRate: costing.hourlyRate,
    cost: costing.cost,
    rationale,
  };
}

function assignBest(
  slot: Slot,
  team: StaffMember[],
  state: ScheduleState,
  config: RotaConfig,
  weights?: ScoreWeights,
  options: { onlyBelowTarget?: boolean } = {},
): boolean {
  const { candidates } = routeSlot(slot, team, state, config, weights);

  for (const candidate of candidates) {
    if (options.onlyBelowTarget) {
      const entry = stateFor(state, candidate.staff.id);
      const projected = entry.paidHours + costShift(candidate.staff, slot, config).paidHours;
      if (projected > candidate.staff.contract.targetHours) continue;
    }
    applyAssignment(state, toAssignment(candidate.staff, slot, config, candidate.rationale));
    return true;
  }
  return false;
}

/**
 * Second pass over the slots nobody could cover.
 *
 * For each gap it looks for someone who has the skill but is already committed
 * that day, and checks whether their existing shift can be handed to somebody
 * else. One level of swapping is enough to clear most gaps without making the
 * result hard for a manager to follow.
 */
function repairGaps(
  gaps: Gap[],
  team: StaffMember[],
  state: ScheduleState,
  config: RotaConfig,
  slotsById: Map<string, Slot>,
  weights?: ScoreWeights,
): void {
  for (const gap of gaps) {
    if (isFilled(gap.slot, state)) continue;

    const blocked = team.filter(
      (staff) =>
        staff.skills.includes(gap.slot.role) &&
        !gap.rejections.some(
          (rejection) =>
            rejection.staffId === staff.id &&
            ['NO_SKILL', 'MISSING_CERTIFICATION', 'DAY_UNAVAILABLE', 'OUTSIDE_ALLOWED_DAYS', 'TIME_OFF', 'NOT_KEY_HOLDER'].includes(
              rejection.code,
            ),
        ),
    );

    for (const staff of blocked) {
      const entry = stateFor(state, staff.id);
      const sameDay = entry.assignments.filter((a) => a.date === gap.slot.date);
      if (sameDay.length !== 1) continue;

      const incumbentShift = sameDay[0];
      const freed = removeAssignment(state, staff.id, incumbentShift.slotId);

      const replacementSlot = slotsById.get(freed.slotId);
      if (replacementSlot && checkEligibility(staff, gap.slot, state, config).ok) {
        const others = team.filter((other) => other.id !== staff.id);
        const { candidates } = routeSlot(replacementSlot, others, state, config, weights);

        if (candidates.length > 0) {
          const replacement = candidates[0];
          applyAssignment(
            state,
            toAssignment(replacement.staff, replacementSlot, config, `${replacement.rationale} (swap cover)`),
          );
          applyAssignment(
            state,
            toAssignment(staff, gap.slot, config, 'freed by swap to cover a hard-to-fill slot'),
          );
          break;
        }
      }
      applyAssignment(state, freed);
    }
  }
}

