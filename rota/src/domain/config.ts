import type { RotaConfig } from './types.ts';

/**
 * House rules. The three hard limits at the top are the ones the venue was
 * asked to enforce; everything else shapes how pleasant the rota is to work.
 */
export const DEFAULT_CONFIG: RotaConfig = {
  legalMaxWeeklyHours: 48,
  minRestHours: 11,
  comfortableRestHours: 13,
  unpaidBreaks: [
    { overHours: 6, breakMinutes: 30 },
    { overHours: 9, breakMinutes: 60 },
  ],
  forbidDoubleShifts: true,
  requireManagerOnShift: true,
  currency: 'GBP',
};

/** Unpaid break for a shift of `grossHours`, taking the largest rule that applies. */
export function unpaidBreakMinutes(grossHours: number, config: RotaConfig): number {
  let minutes = 0;
  for (const rule of config.unpaidBreaks) {
    if (grossHours > rule.overHours) minutes = Math.max(minutes, rule.breakMinutes);
  }
  return minutes;
}
