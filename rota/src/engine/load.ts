import { readFileSync } from 'node:fs';
import { expandSkills, ROLES } from '../domain/roles.ts';
import { toMinutes } from '../domain/time.ts';
import type { RoleCode, ShiftTemplate, StaffMember } from '../domain/types.ts';

interface RawStaff extends Omit<StaffMember, 'skills' | 'primaryRole'> {
  skills: string[];
  primaryRole: RoleCode;
}

/** Loads team.json, expanding skill packs and validating every reference. */
export function loadTeam(path: string): StaffMember[] {
  const parsed = JSON.parse(readFileSync(path, 'utf8')) as { staff: RawStaff[] };
  const seen = new Set<string>();

  return parsed.staff.map((raw) => {
    if (seen.has(raw.id)) throw new Error(`Duplicate staff id: ${raw.id}`);
    seen.add(raw.id);

    const skills = expandSkills(raw.skills);
    if (!skills.includes(raw.primaryRole)) {
      throw new Error(`${raw.name}: primaryRole ${raw.primaryRole} is not in their skill set`);
    }
    if (raw.contract.maxHours < raw.contract.targetHours) {
      throw new Error(`${raw.name}: contract maxHours is below targetHours`);
    }
    for (const day of raw.availability.unavailableDays) {
      if (raw.availability.onlyDays?.includes(day)) {
        throw new Error(`${raw.name}: ${day} is both an allowed and an unavailable day`);
      }
    }
    return { ...raw, skills } satisfies StaffMember;
  });
}

/** Loads shifts.json and checks every role and time is well formed. */
export function loadShiftTemplates(path: string): ShiftTemplate[] {
  const parsed = JSON.parse(readFileSync(path, 'utf8')) as { templates: ShiftTemplate[] };
  const seen = new Set<string>();

  for (const template of parsed.templates) {
    if (seen.has(template.id)) throw new Error(`Duplicate shift template id: ${template.id}`);
    seen.add(template.id);
    toMinutes(template.start);
    toMinutes(template.end);
    if (template.days.length === 0) throw new Error(`${template.id}: no days configured`);
    for (const demand of template.demand) {
      if (!(demand.role in ROLES)) throw new Error(`${template.id}: unknown role ${demand.role}`);
      if (demand.max < demand.min) throw new Error(`${template.id}: ${demand.role} max is below min`);
    }
  }
  return parsed.templates;
}
