import { endMinutesFor, dayCodeOf, toMinutes, weekDates } from '../domain/time.ts';
import type { ShiftTemplate, Slot } from '../domain/types.ts';

/**
 * Expands templates across the week into one Slot per unit of headcount.
 * Units up to `min` are marked required; the `min`..`max` tail is a top-up the
 * scheduler fills only when contracted capacity is still going spare.
 */
export function expandSlots(weekStart: string, templates: ShiftTemplate[]): Slot[] {
  const slots: Slot[] = [];

  for (const date of weekDates(weekStart)) {
    const day = dayCodeOf(date);
    for (const template of templates) {
      if (!template.days.includes(day)) continue;

      const startMinutes = toMinutes(template.start);
      const endMinutes = endMinutesFor(template.start, template.end);
      // The key-holder requirement belongs to the shift, not to each role, so
      // it lands on the shift lead: the first unit of the first demand line.
      let keyHolderPending = template.requiresKeyHolder;

      for (const demand of template.demand) {
        for (let index = 0; index < demand.max; index += 1) {
          slots.push({
            id: `${date}:${template.id}:${demand.role}:${index + 1}`,
            templateId: template.id,
            templateLabel: template.label,
            band: template.band,
            department: template.department,
            role: demand.role,
            date,
            day,
            start: template.start,
            end: template.end,
            startMinutes,
            endMinutes,
            priority: demand.priority,
            required: index < demand.min,
            requiresKeyHolder: keyHolderPending,
          });
          keyHolderPending = false;
        }
      }
    }
  }
  return slots;
}
