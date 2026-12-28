import { DEFAULT_CONFIG } from '../domain/config.ts';
import { weekStartFor } from '../domain/time.ts';
import type { Rota, RotaConfig, ShiftTemplate, StaffMember, StaffWeekSummary } from '../domain/types.ts';
import type { ScoreWeights } from './eligibility.ts';
import { buildSchedule } from './scheduler.ts';
import { expandSlots } from './slots.ts';
import { allAssignments, round2, type ScheduleState } from './state.ts';
import { validateRota } from './validate.ts';

export interface GenerateOptions {
  weekStart: string;
  team: StaffMember[];
  templates: ShiftTemplate[];
  config?: RotaConfig;
  weights?: ScoreWeights;
  /** Fixed timestamp so repeated runs produce identical files. */
  generatedAt?: string;
}

/** End-to-end: expand the week, route every slot, audit the result. */
export function generateRota(options: GenerateOptions): Rota {
  const config = options.config ?? DEFAULT_CONFIG;
  const weekStart = weekStartFor(options.weekStart);
  const slots = expandSlots(weekStart, options.templates);

  const { state, gaps } = buildSchedule(weekStart, options.team, slots, config, options.weights);
  const assignments = allAssignments(state);
  const violations = validateRota(state, options.team, gaps, config);

  const requiredSlots = slots.filter((slot) => slot.required).length;
  const filledRequiredSlots = requiredSlots - gaps.length;

  return {
    weekStart,
    weekEnd: weekDatesEnd(weekStart),
    generatedAt: options.generatedAt ?? new Date().toISOString(),
    assignments,
    gaps,
    violations,
    summary: {
      byStaff: summarise(state, options.team),
      totalPaidHours: round2(assignments.reduce((sum, a) => sum + a.paidHours, 0)),
      totalCost: round2(assignments.reduce((sum, a) => sum + a.cost, 0)),
      requiredSlots,
      filledRequiredSlots,
      fillRate: requiredSlots === 0 ? 1 : round2(filledRequiredSlots / requiredSlots),
    },
  };
}

function weekDatesEnd(weekStart: string): string {
  const ms = Date.parse(`${weekStart}T00:00:00Z`) + 6 * 86_400_000;
  return new Date(ms).toISOString().slice(0, 10);
}

function summarise(state: ScheduleState, team: StaffMember[]): StaffWeekSummary[] {
  return team.map((staff) => {
    const entry = state.byStaff.get(staff.id);
    const assignments = entry?.assignments ?? [];
    return {
      staffId: staff.id,
      staffName: staff.name,
      shifts: assignments.length,
      daysWorked: entry?.datesWorked.size ?? 0,
      grossHours: round2(assignments.reduce((sum, a) => sum + a.grossHours, 0)),
      paidHours: entry?.paidHours ?? 0,
      targetHours: staff.contract.targetHours,
      maxHours: staff.contract.maxHours,
      cost: round2(assignments.reduce((sum, a) => sum + a.cost, 0)),
      utilisation: round2((entry?.paidHours ?? 0) / Math.max(staff.contract.targetHours, 1)),
    };
  });
}

export { buildSchedule, expandSlots, validateRota };
export * from './eligibility.ts';
export * from './load.ts';
