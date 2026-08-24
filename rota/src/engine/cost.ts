import { unpaidBreakMinutes } from '../domain/config.ts';
import { role } from '../domain/roles.ts';
import type { RoleCode, RotaConfig, Slot, StaffMember } from '../domain/types.ts';
import { round2 } from './state.ts';

export interface ShiftCosting {
  grossHours: number;
  paidHours: number;
  hourlyRate: number;
  cost: number;
}

export function hourlyRateFor(staff: StaffMember, roleCode: RoleCode): number {
  return staff.hourlyRate ?? role(roleCode).defaultHourlyRate;
}

/** Hours and money for one person on one slot, after unpaid breaks. */
export function costShift(staff: StaffMember, slot: Slot, config: RotaConfig): ShiftCosting {
  const grossHours = (slot.endMinutes - slot.startMinutes) / 60;
  const paidHours = round2(grossHours - unpaidBreakMinutes(grossHours, config) / 60);
  const hourlyRate = hourlyRateFor(staff, slot.role);
  return {
    grossHours: round2(grossHours),
    paidHours,
    hourlyRate,
    cost: round2(paidHours * hourlyRate),
  };
}

export function formatMoney(value: number, config: RotaConfig): string {
  const symbol = config.currency === 'GBP' ? '£' : '';
  return `${symbol}${value.toFixed(2)}`;
}
