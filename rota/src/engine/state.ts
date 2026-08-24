import { absoluteMinutes } from '../domain/time.ts';
import type { Assignment, StaffMember } from '../domain/types.ts';

export interface StaffState {
  staff: StaffMember;
  assignments: Assignment[];
  paidHours: number;
  datesWorked: Set<string>;
  weekendShifts: number;
  lateFinishes: number;
}

export interface ScheduleState {
  weekStart: string;
  byStaff: Map<string, StaffState>;
}

export function createState(weekStart: string, team: StaffMember[]): ScheduleState {
  const byStaff = new Map<string, StaffState>();
  for (const staff of team) {
    byStaff.set(staff.id, {
      staff,
      assignments: [],
      paidHours: 0,
      datesWorked: new Set(),
      weekendShifts: 0,
      lateFinishes: 0,
    });
  }
  return { weekStart, byStaff };
}

export function stateFor(state: ScheduleState, staffId: string): StaffState {
  const found = state.byStaff.get(staffId);
  if (!found) throw new Error(`Unknown staff id: ${staffId}`);
  return found;
}

export function applyAssignment(state: ScheduleState, assignment: Assignment): void {
  const entry = stateFor(state, assignment.staffId);
  entry.assignments.push(assignment);
  entry.paidHours = round2(entry.paidHours + assignment.paidHours);
  entry.datesWorked.add(assignment.date);
  if (assignment.day === 'SAT' || assignment.day === 'SUN') entry.weekendShifts += 1;
  if (assignment.endMinutes >= 23 * 60) entry.lateFinishes += 1;
}

export function removeAssignment(state: ScheduleState, staffId: string, slotId: string): Assignment {
  const entry = stateFor(state, staffId);
  const index = entry.assignments.findIndex((a) => a.slotId === slotId);
  if (index === -1) throw new Error(`${staffId} is not assigned to ${slotId}`);
  const [removed] = entry.assignments.splice(index, 1);
  entry.paidHours = round2(entry.paidHours - removed.paidHours);
  if (!entry.assignments.some((a) => a.date === removed.date)) entry.datesWorked.delete(removed.date);
  if (removed.day === 'SAT' || removed.day === 'SUN') entry.weekendShifts -= 1;
  if (removed.endMinutes >= 23 * 60) entry.lateFinishes -= 1;
  return removed;
}

export function allAssignments(state: ScheduleState): Assignment[] {
  return [...state.byStaff.values()]
    .flatMap((entry) => entry.assignments)
    .sort(
      (a, b) =>
        absoluteMinutes(state.weekStart, a.date, a.startMinutes) -
          absoluteMinutes(state.weekStart, b.date, b.startMinutes) ||
        a.staffName.localeCompare(b.staffName),
    );
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}
