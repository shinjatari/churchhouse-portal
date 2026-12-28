import type { Certification, Department, RoleCode, RoleDefinition } from './types.ts';

/**
 * The role catalogue.
 *
 * `grade` is department-relative: a higher grade covers every lower-graded
 * role in the same department when a skill pack is expanded. That is what lets
 * a kitchen lead be rostered down to potwash on a quiet Tuesday, while keeping
 * Maria pinned to exactly the two jobs she is signed off for.
 *
 * Rates are PLACEHOLDERS pending the real payroll export — see docs/ROTA_SPEC.md.
 */
export const ROLES: Record<RoleCode, RoleDefinition> = {
  GENERAL_MANAGER: {
    code: 'GENERAL_MANAGER', label: 'General Manager', department: 'MANAGEMENT', grade: 50,
    requiresCertifications: ['PERSONAL_LICENCE'], isManager: true, canKeyHold: true, defaultHourlyRate: 22,
  },
  DUTY_MANAGER: {
    code: 'DUTY_MANAGER', label: 'Duty Manager', department: 'MANAGEMENT', grade: 40,
    requiresCertifications: ['PERSONAL_LICENCE'], isManager: true, canKeyHold: true, defaultHourlyRate: 18,
  },
  FLOOR_MANAGER: {
    code: 'FLOOR_MANAGER', label: 'Floor Manager', department: 'MANAGEMENT', grade: 30,
    requiresCertifications: [], isManager: true, canKeyHold: true, defaultHourlyRate: 16.5,
  },
  BAR_MANAGER: {
    code: 'BAR_MANAGER', label: 'Bar Manager', department: 'MANAGEMENT', grade: 30,
    requiresCertifications: ['PERSONAL_LICENCE'], isManager: true, canKeyHold: true, defaultHourlyRate: 16.5,
  },

  BARTENDER: {
    code: 'BARTENDER', label: 'Bartender', department: 'BAR', grade: 30,
    requiresCertifications: [], isManager: false, canKeyHold: false, defaultHourlyRate: 13.5,
  },
  BARISTA: {
    code: 'BARISTA', label: 'Barista', department: 'BAR', grade: 20,
    requiresCertifications: [], isManager: false, canKeyHold: false, defaultHourlyRate: 13,
  },
  BARBACK: {
    code: 'BARBACK', label: 'Barback', department: 'BAR', grade: 10,
    requiresCertifications: [], isManager: false, canKeyHold: false, defaultHourlyRate: 12.21,
  },

  HOST: {
    code: 'HOST', label: 'Host', department: 'FLOOR', grade: 30,
    requiresCertifications: [], isManager: false, canKeyHold: false, defaultHourlyRate: 13,
  },
  WAITER: {
    code: 'WAITER', label: 'Waiter / Waitress', department: 'FLOOR', grade: 25,
    requiresCertifications: [], isManager: false, canKeyHold: false, defaultHourlyRate: 12.75,
  },
  FOOD_RUNNER: {
    code: 'FOOD_RUNNER', label: 'Food Runner', department: 'FLOOR', grade: 20,
    requiresCertifications: [], isManager: false, canKeyHold: false, defaultHourlyRate: 12.21,
  },
  GLASS_COLLECTOR: {
    code: 'GLASS_COLLECTOR', label: 'Glass Collector', department: 'FLOOR', grade: 10,
    requiresCertifications: [], isManager: false, canKeyHold: false, defaultHourlyRate: 12.21,
  },

  HEAD_CHEF: {
    code: 'HEAD_CHEF', label: 'Head Chef', department: 'KITCHEN', grade: 50,
    requiresCertifications: ['FOOD_HYGIENE_L3'], isManager: true, canKeyHold: true, defaultHourlyRate: 20,
  },
  KITCHEN_LEAD: {
    code: 'KITCHEN_LEAD', label: 'Kitchen Lead', department: 'KITCHEN', grade: 40,
    requiresCertifications: ['FOOD_HYGIENE_L2'], isManager: false, canKeyHold: true, defaultHourlyRate: 17,
  },
  CHEF: {
    code: 'CHEF', label: 'Chef', department: 'KITCHEN', grade: 30,
    requiresCertifications: ['FOOD_HYGIENE_L2'], isManager: false, canKeyHold: false, defaultHourlyRate: 15,
  },
  COMMIS_CHEF: {
    code: 'COMMIS_CHEF', label: 'Commis Chef', department: 'KITCHEN', grade: 20,
    requiresCertifications: ['FOOD_HYGIENE_L2'], isManager: false, canKeyHold: false, defaultHourlyRate: 13,
  },
  KITCHEN_PORTER: {
    code: 'KITCHEN_PORTER', label: 'Kitchen Porter / Potwash', department: 'KITCHEN', grade: 10,
    requiresCertifications: [], isManager: false, canKeyHold: false, defaultHourlyRate: 12.21,
  },

  SECURITY: {
    code: 'SECURITY', label: 'Security', department: 'SECURITY', grade: 30,
    requiresCertifications: ['SIA'], isManager: false, canKeyHold: false, defaultHourlyRate: 16,
  },
};

export const ALL_ROLES = Object.keys(ROLES) as RoleCode[];

export function role(code: RoleCode): RoleDefinition {
  const found = ROLES[code];
  if (!found) throw new Error(`Unknown role: ${code}`);
  return found;
}

export function rolesInDepartment(department: Department): RoleDefinition[] {
  return ALL_ROLES.map(role).filter((r) => r.department === department);
}

/**
 * Skill packs — shorthand used in team.json so the data file stays readable.
 *
 * `KITCHEN_ALL` means "potwash through to head chef", which is how the kitchen
 * brigade actually works here. `FOH_ALL` covers the floor jobs, `BAR_ALL` adds
 * the bar, `MANAGEMENT_ALL` adds the management roles on top.
 */
export const SKILL_PACKS: Record<string, RoleCode[]> = {
  KITCHEN_ALL: ['HEAD_CHEF', 'KITCHEN_LEAD', 'CHEF', 'COMMIS_CHEF', 'KITCHEN_PORTER'],
  KITCHEN_CHEF: ['CHEF', 'COMMIS_CHEF', 'KITCHEN_PORTER'],
  KITCHEN_PORTER_ONLY: ['KITCHEN_PORTER'],
  FOH_ALL: ['HOST', 'WAITER', 'FOOD_RUNNER', 'GLASS_COLLECTOR'],
  BAR_ALL: ['BARTENDER', 'BARISTA', 'BARBACK'],
  MANAGEMENT_ALL: ['GENERAL_MANAGER', 'DUTY_MANAGER', 'FLOOR_MANAGER', 'BAR_MANAGER'],
  SHIFT_MANAGEMENT: ['DUTY_MANAGER', 'FLOOR_MANAGER', 'BAR_MANAGER'],
};

/** Expands a mixed list of pack names and role codes into distinct role codes. */
export function expandSkills(entries: string[]): RoleCode[] {
  const out = new Set<RoleCode>();
  for (const entry of entries) {
    const pack = SKILL_PACKS[entry];
    if (pack) {
      for (const code of pack) out.add(code);
    } else if (entry in ROLES) {
      out.add(entry as RoleCode);
    } else {
      throw new Error(`Unknown skill or skill pack: ${entry}`);
    }
  }
  return [...out];
}

export function missingCertifications(
  held: Certification[],
  roleCode: RoleCode,
): Certification[] {
  return role(roleCode).requiresCertifications.filter((c) => !held.includes(c));
}
