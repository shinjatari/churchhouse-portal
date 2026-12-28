/**
 * Core rota domain types for Church House Banbury.
 *
 * Everything in this file is framework-free and side-effect-free so it can be
 * reused by the CLI, an API route, or a React front-end without change.
 */

export type Department =
  | 'MANAGEMENT'
  | 'BAR'
  | 'FLOOR'
  | 'KITCHEN'
  | 'SECURITY';

/** Every job a person can be rostered into. */
export type RoleCode =
  // Management
  | 'GENERAL_MANAGER'
  | 'DUTY_MANAGER'
  | 'FLOOR_MANAGER'
  | 'BAR_MANAGER'
  // Bar
  | 'BARTENDER'
  | 'BARISTA'
  | 'BARBACK'
  // Floor / front of house
  | 'HOST'
  | 'WAITER'
  | 'FOOD_RUNNER'
  | 'GLASS_COLLECTOR'
  // Kitchen
  | 'HEAD_CHEF'
  | 'KITCHEN_LEAD'
  | 'CHEF'
  | 'COMMIS_CHEF'
  | 'KITCHEN_PORTER'
  // Security
  | 'SECURITY';

export type Certification =
  | 'PERSONAL_LICENCE'
  | 'SIA'
  | 'FOOD_HYGIENE_L2'
  | 'FOOD_HYGIENE_L3'
  | 'FIRST_AID'
  | 'ALLERGEN_TRAINED';

export type DayCode = 'MON' | 'TUE' | 'WED' | 'THU' | 'FRI' | 'SAT' | 'SUN';

export type ShiftBand = 'OPEN' | 'MORNING' | 'MID' | 'EVENING' | 'CLOSE';

export type DemandPriority = 'CRITICAL' | 'HIGH' | 'STANDARD' | 'NICE_TO_HAVE';

export interface RoleDefinition {
  code: RoleCode;
  label: string;
  department: Department;
  /** Higher grade covers lower-graded roles in the same department. */
  grade: number;
  /** Certifications a person must hold to be rostered into this role. */
  requiresCertifications: Certification[];
  /** True when the role satisfies the "a manager is on shift" requirement. */
  isManager: boolean;
  /** Roles that may key-hold: open the building or lock up at close. */
  canKeyHold: boolean;
  defaultHourlyRate: number;
}

export interface ContractTerms {
  type: 'FULL_TIME' | 'PART_TIME' | 'ZERO_HOURS' | 'SALARIED';
  /** Hours the scheduler tries to reach for this person. */
  targetHours: number;
  /** Hard ceiling for this person; never exceeds the legal weekly cap. */
  maxHours: number;
  maxDaysPerWeek: number;
  maxConsecutiveDays: number;
}

export interface Availability {
  /** Days this person can never work, e.g. ['TUE']. */
  unavailableDays: DayCode[];
  /** When set, the ONLY days this person may work, e.g. ['SAT','SUN']. */
  onlyDays: DayCode[] | null;
  /** Earliest clock-in as HH:MM, or null for no restriction. */
  earliestStart: string | null;
  /** Latest clock-out as HH:MM ('24:00' means midnight), or null. */
  latestEnd: string | null;
  /** Dated absences (holiday, sickness) as ISO yyyy-mm-dd. */
  timeOff: string[];
  /** Free-text provenance so managers know what still needs confirming. */
  note?: string;
}

export interface StaffMember {
  id: string;
  name: string;
  homeDepartment: Department;
  /** Chain of command weight; 100 is the most senior person on site. */
  seniority: number;
  /** Every role this person is signed off to work. */
  skills: RoleCode[];
  /** Role the scheduler places them in first when there is a free choice. */
  primaryRole: RoleCode;
  certifications: Certification[];
  contract: ContractTerms;
  availability: Availability;
  preferredBands: ShiftBand[];
  /** Overrides the role's default rate when set. */
  hourlyRate: number | null;
  notes?: string;
}

export interface RoleDemand {
  role: RoleCode;
  /** Headcount that MUST be present; unfilled units are reported as gaps. */
  min: number;
  /** Headcount the scheduler will fill when spare capacity exists. */
  max: number;
  priority: DemandPriority;
}

export interface ShiftTemplate {
  id: string;
  label: string;
  band: ShiftBand;
  department: Department;
  /** HH:MM. An end earlier than the start rolls over to the next day. */
  start: string;
  end: string;
  days: DayCode[];
  demand: RoleDemand[];
  /** Shift needs a key-holder present (open-up or lock-up). */
  requiresKeyHolder: boolean;
}

/** One unit of headcount on one shift on one date — what the router fills. */
export interface Slot {
  id: string;
  templateId: string;
  templateLabel: string;
  band: ShiftBand;
  department: Department;
  role: RoleCode;
  date: string; // yyyy-mm-dd
  day: DayCode;
  start: string;
  end: string;
  /** Minutes from midnight on `date`; end may exceed 1440 for past-midnight. */
  startMinutes: number;
  endMinutes: number;
  priority: DemandPriority;
  /** Whether this unit is part of `min` (required) or the `max` top-up. */
  required: boolean;
  requiresKeyHolder: boolean;
}

export interface Assignment {
  slotId: string;
  staffId: string;
  staffName: string;
  role: RoleCode;
  roleLabel: string;
  date: string;
  day: DayCode;
  start: string;
  end: string;
  startMinutes: number;
  endMinutes: number;
  /** Clock hours on site. */
  grossHours: number;
  /** Gross hours less unpaid breaks — the billable figure. */
  paidHours: number;
  hourlyRate: number;
  cost: number;
  /** Why the router chose this person, for manager-facing explanations. */
  rationale: string;
}

export type RejectionCode =
  | 'NO_SKILL'
  | 'MISSING_CERTIFICATION'
  | 'DAY_UNAVAILABLE'
  | 'OUTSIDE_ALLOWED_DAYS'
  | 'TIME_OFF'
  | 'EARLIEST_START'
  | 'LATEST_END'
  | 'DOUBLE_SHIFT'
  | 'INSUFFICIENT_REST'
  | 'CONTRACT_MAX_HOURS'
  | 'LEGAL_MAX_HOURS'
  | 'MAX_DAYS_PER_WEEK'
  | 'MAX_CONSECUTIVE_DAYS'
  | 'ALREADY_ON_SLOT'
  | 'NOT_KEY_HOLDER';

export interface Rejection {
  staffId: string;
  staffName: string;
  code: RejectionCode;
  detail: string;
}

export interface Candidate {
  staff: StaffMember;
  /** Lower is better. */
  score: number;
  rationale: string;
}

export interface Gap {
  slot: Slot;
  /** Every person considered and why each was ruled out. */
  rejections: Rejection[];
}

export type ViolationSeverity = 'BREACH' | 'WARNING';

export interface Violation {
  severity: ViolationSeverity;
  code: RejectionCode | 'UNFILLED_REQUIRED_SLOT' | 'NO_MANAGER_ON_SHIFT' | 'NO_KEY_HOLDER' | 'UNDER_TARGET_HOURS' | 'OVER_TARGET_HOURS';
  staffId?: string;
  staffName?: string;
  date?: string;
  detail: string;
}

export interface StaffWeekSummary {
  staffId: string;
  staffName: string;
  shifts: number;
  daysWorked: number;
  grossHours: number;
  paidHours: number;
  targetHours: number;
  maxHours: number;
  cost: number;
  utilisation: number;
}

export interface Rota {
  weekStart: string;
  weekEnd: string;
  generatedAt: string;
  assignments: Assignment[];
  gaps: Gap[];
  violations: Violation[];
  summary: {
    byStaff: StaffWeekSummary[];
    totalPaidHours: number;
    totalCost: number;
    requiredSlots: number;
    filledRequiredSlots: number;
    fillRate: number;
  };
}

export interface RotaConfig {
  /** Statutory ceiling applied to everyone regardless of contract. */
  legalMaxWeeklyHours: number;
  minRestHours: number;
  /** Rest below this (but at or above the legal minimum) scores a penalty. */
  comfortableRestHours: number;
  /** Unpaid break minutes keyed by the shift length that triggers them. */
  unpaidBreaks: { overHours: number; breakMinutes: number }[];
  /** Block the same person working a morning and an evening on one date. */
  forbidDoubleShifts: boolean;
  /** Require at least one manager-grade role on every trading shift. */
  requireManagerOnShift: boolean;
  currency: string;
}
