import { ROLES } from '../domain/roles.ts';
import { absoluteMinutes } from '../domain/time.ts';
import type { Gap, RotaConfig, StaffMember, Violation } from '../domain/types.ts';
import type { ScheduleState } from './state.ts';
import { allAssignments } from './state.ts';

/**
 * Independent audit of a finished rota.
 *
 * The scheduler already refuses to break the hard rules, so anything reported
 * here is either a genuine bug or a rule that cannot be satisfied with the
 * current team — both of which a manager needs to see before publishing.
 */
export function validateRota(
  state: ScheduleState,
  team: StaffMember[],
  gaps: Gap[],
  config: RotaConfig,
): Violation[] {
  const violations: Violation[] = [];

  for (const gap of gaps) {
    violations.push({
      severity: 'BREACH',
      code: 'UNFILLED_REQUIRED_SLOT',
      date: gap.slot.date,
      detail: `${gap.slot.date} ${gap.slot.templateLabel} ${gap.slot.start}-${gap.slot.end}: no ${ROLES[gap.slot.role].label} available`,
    });
  }

  for (const staff of team) {
    const entry = state.byStaff.get(staff.id);
    if (!entry) continue;

    if (entry.paidHours > config.legalMaxWeeklyHours) {
      violations.push({
        severity: 'BREACH', code: 'LEGAL_MAX_HOURS', staffId: staff.id, staffName: staff.name,
        detail: `${entry.paidHours}h exceeds the ${config.legalMaxWeeklyHours}h weekly cap`,
      });
    }
    if (entry.paidHours > staff.contract.maxHours) {
      violations.push({
        severity: 'BREACH', code: 'CONTRACT_MAX_HOURS', staffId: staff.id, staffName: staff.name,
        detail: `${entry.paidHours}h exceeds their ${staff.contract.maxHours}h contract cap`,
      });
    }
    if (entry.datesWorked.size > staff.contract.maxDaysPerWeek) {
      violations.push({
        severity: 'BREACH', code: 'MAX_DAYS_PER_WEEK', staffId: staff.id, staffName: staff.name,
        detail: `${entry.datesWorked.size} days worked (max ${staff.contract.maxDaysPerWeek})`,
      });
    }

    const sorted = [...entry.assignments].sort(
      (a, b) =>
        absoluteMinutes(state.weekStart, a.date, a.startMinutes) -
        absoluteMinutes(state.weekStart, b.date, b.startMinutes),
    );

    for (let i = 1; i < sorted.length; i += 1) {
      const previous = sorted[i - 1];
      const current = sorted[i];
      const restHours =
        (absoluteMinutes(state.weekStart, current.date, current.startMinutes) -
          absoluteMinutes(state.weekStart, previous.date, previous.endMinutes)) / 60;

      if (restHours < config.minRestHours) {
        violations.push({
          severity: 'BREACH', code: 'INSUFFICIENT_REST', staffId: staff.id, staffName: staff.name, date: current.date,
          detail: `${restHours.toFixed(1)}h between ${previous.date} ${previous.end} and ${current.date} ${current.start} (min ${config.minRestHours}h)`,
        });
      }
      if (config.forbidDoubleShifts && previous.date === current.date) {
        violations.push({
          severity: 'BREACH', code: 'DOUBLE_SHIFT', staffId: staff.id, staffName: staff.name, date: current.date,
          detail: `two shifts on ${current.date}`,
        });
      }
    }

    if (entry.paidHours > 0 && entry.paidHours < staff.contract.targetHours * 0.6) {
      violations.push({
        severity: 'WARNING', code: 'UNDER_TARGET_HOURS', staffId: staff.id, staffName: staff.name,
        detail: `${entry.paidHours}h against a ${staff.contract.targetHours}h target`,
      });
    }
    if (entry.paidHours > staff.contract.targetHours * 1.15) {
      violations.push({
        severity: 'WARNING', code: 'OVER_TARGET_HOURS', staffId: staff.id, staffName: staff.name,
        detail: `${entry.paidHours}h against a ${staff.contract.targetHours}h target — overtime cost, still inside their ${staff.contract.maxHours}h cap`,
      });
    }
  }

  if (config.requireManagerOnShift) {
    violations.push(...unmanagedShifts(state));
  }

  return violations;
}

/**
 * A shift is covered when a manager-grade person is on site for any part of it.
 *
 * The duty manager runs the whole building, so the kitchen and the door do not
 * each need their own manager — they need one to be here while they are open.
 */
function unmanagedShifts(state: ScheduleState): Violation[] {
  const assignments = allAssignments(state);
  const managerWindows = assignments
    .filter((a) => ROLES[a.role].isManager)
    .map((a) => ({
      from: absoluteMinutes(state.weekStart, a.date, a.startMinutes),
      to: absoluteMinutes(state.weekStart, a.date, a.endMinutes),
    }));

  const shifts = new Map<string, { date: string; label: string; from: number; to: number }>();
  for (const a of assignments) {
    const [date, templateId] = a.slotId.split(':');
    const key = `${date}:${templateId}`;
    if (shifts.has(key)) continue;
    shifts.set(key, {
      date,
      label: `${templateId} ${a.start}-${a.end}`,
      from: absoluteMinutes(state.weekStart, date, a.startMinutes),
      to: absoluteMinutes(state.weekStart, date, a.endMinutes),
    });
  }

  const violations: Violation[] = [];
  for (const shift of shifts.values()) {
    const covered = managerWindows.some((w) => w.from < shift.to && shift.from < w.to);
    if (!covered) {
      violations.push({
        severity: 'WARNING',
        code: 'NO_MANAGER_ON_SHIFT',
        date: shift.date,
        detail: `${shift.label} runs with no manager on site`,
      });
    }
  }
  return violations;
}
