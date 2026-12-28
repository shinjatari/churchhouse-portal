import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_CONFIG } from '../domain/config.ts';
import { ALL_ROLES, ROLES } from '../domain/roles.ts';
import {
  dayCodeOf, endMinutesFor, formatShortDate, isValidIsoDate, toMinutes, weekStartFor,
} from '../domain/time.ts';
import { explainCandidate } from '../engine/backfill.ts';
import { routeSlot } from '../engine/eligibility.ts';
import { generateRota } from '../engine/index.ts';
import { loadShiftTemplates, loadTeam } from '../engine/load.ts';
import { applyAssignment, createState } from '../engine/state.ts';
import type { Assignment, RoleCode, Rota, ShiftBand, Slot } from '../domain/types.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const DATA = resolve(HERE, '../../data');

const USAGE = `Ask the router directly: who can work this shift, and why not everyone else?

Usage: npm run router -- --role <ROLE> [options]

  --role   <ROLE>   the job to fill (required), e.g. BARTENDER
  --date   <date>   the day it falls on (default: the Saturday of the week)
  --start  <HH:MM>  shift start (default: 16:00)
  --end    <HH:MM>  shift end, may pass midnight (default: 00:00)
  --week   <date>   any date in the rota week (default: today)
  --free            ignore who is already booked — pure capability only
  --rota   <file>   route against a saved rota-<week>.json
  --team   <file>   team file (default: rota/data/team.json)
  --shifts <file>   shift templates (default: rota/data/shifts.json)
  --roles           list every role the router understands, then exit
  --json            machine-readable output

By default the router answers against the generated week, so it accounts for
who is already committed. --free answers "who could ever do this job".`;

interface Args {
  role: RoleCode | '';
  date?: string;
  start: string;
  end: string;
  week: string;
  free: boolean;
  rota?: string;
  team: string;
  shifts: string;
  json: boolean;
}

function listRoles(): string {
  const byDepartment = new Map<string, string[]>();
  for (const code of ALL_ROLES) {
    const definition = ROLES[code];
    const line = `  ${code.padEnd(17)} ${definition.label}${definition.requiresCertifications.length > 0 ? `  (needs ${definition.requiresCertifications.join(', ')})` : ''}`;
    byDepartment.set(definition.department, [...(byDepartment.get(definition.department) ?? []), line]);
  }
  return [...byDepartment.entries()]
    .map(([department, lines]) => `${department}\n${lines.join('\n')}`)
    .join('\n\n');
}

function parseArgs(argv: string[]): Args {
  const args: Args = {
    role: '', start: '16:00', end: '00:00',
    week: new Date().toISOString().slice(0, 10),
    free: false,
    team: join(DATA, 'team.json'),
    shifts: join(DATA, 'shifts.json'),
    json: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    const value = argv[i + 1];
    switch (flag) {
      case '--role': args.role = (value ?? '').toUpperCase() as RoleCode; i += 1; break;
      case '--date': args.date = value; i += 1; break;
      case '--start': args.start = value; i += 1; break;
      case '--end': args.end = value; i += 1; break;
      case '--week': args.week = value; i += 1; break;
      case '--free': args.free = true; break;
      case '--rota': args.rota = value; i += 1; break;
      case '--team': args.team = value; i += 1; break;
      case '--shifts': args.shifts = value; i += 1; break;
      case '--json': args.json = true; break;
      case '--roles': console.log(listRoles()); process.exit(0); break;
      case '--help': console.log(USAGE); process.exit(0); break;
      default:
        if (flag.startsWith('--')) throw new Error(`Unknown flag: ${flag}\n\n${USAGE}`);
    }
  }

  if (!args.role) throw new Error(`--role is required\n\n${USAGE}`);
  if (!(args.role in ROLES)) {
    throw new Error(`Unknown role: ${args.role}\n\nRun with --roles to see them all.`);
  }
  toMinutes(args.start);
  toMinutes(args.end);
  for (const [name, value] of [['--week', args.week], ['--date', args.date]] as const) {
    if (value && !isValidIsoDate(value)) throw new Error(`${name} must be yyyy-mm-dd, got: ${value}`);
  }
  return args;
}

function bandFor(startMinutes: number): ShiftBand {
  if (startMinutes < 10 * 60) return 'OPEN';
  if (startMinutes < 12 * 60) return 'MORNING';
  if (startMinutes < 16 * 60) return 'MID';
  if (startMinutes < 20 * 60) return 'EVENING';
  return 'CLOSE';
}

function main(): void {
  const args = parseArgs(process.argv.slice(2));
  const team = loadTeam(args.team);
  const templates = loadShiftTemplates(args.shifts);
  const weekStart = weekStartFor(args.week);
  const role = args.role as RoleCode;

  // Default to the Saturday — the shift that is hardest to staff.
  const date = args.date ?? new Date(Date.parse(`${weekStart}T00:00:00Z`) + 5 * 86_400_000).toISOString().slice(0, 10);
  const startMinutes = toMinutes(args.start);
  const endMinutes = endMinutesFor(args.start, args.end);

  const slot: Slot = {
    id: `${date}:ROUTER_QUERY:${role}:1`,
    templateId: 'ROUTER_QUERY',
    templateLabel: 'Router query',
    band: bandFor(startMinutes),
    department: ROLES[role].department,
    role,
    date,
    day: dayCodeOf(date),
    start: args.start,
    end: args.end,
    startMinutes,
    endMinutes,
    priority: 'CRITICAL',
    required: true,
    requiresKeyHolder: false,
  };

  let assignments: Assignment[] = [];
  let basis = 'an empty week — pure capability, ignoring current commitments';
  if (!args.free) {
    if (args.rota) {
      if (!existsSync(args.rota)) throw new Error(`No such rota file: ${args.rota}`);
      const saved = JSON.parse(readFileSync(args.rota, 'utf8')) as Rota;
      if (weekStartFor(saved.weekStart) !== weekStart) {
        throw new Error(`${args.rota} is for week ${saved.weekStart}, not ${weekStart}`);
      }
      assignments = saved.assignments;
      basis = `the saved rota in ${args.rota}`;
    } else {
      assignments = generateRota({ weekStart, team, templates, config: DEFAULT_CONFIG }).assignments;
      basis = `the generated week of ${weekStart}`;
    }
  }

  const state = createState(weekStart, team);
  for (const assignment of assignments) applyAssignment(state, assignment);

  const { candidates, rejections } = routeSlot(slot, team, state, DEFAULT_CONFIG);
  const options = candidates.map((candidate) =>
    explainCandidate(candidate.staff, candidate.score, candidate.rationale, slot, state, DEFAULT_CONFIG),
  );

  if (args.json) {
    console.log(JSON.stringify({ slot, basis, options, rejections }, null, 2));
    if (options.length === 0) process.exitCode = 1;
    return;
  }

  const lines: string[] = [];
  lines.push(`${ROLES[role].label} · ${dayCodeOf(date)} ${formatShortDate(date)} · ${args.start}–${args.end}`);
  lines.push(`Routed against ${basis}.`, '');

  if (options.length === 0) {
    lines.push('  NOBODY CAN WORK THIS.');
  } else {
    lines.push(`Can work it (${options.length}), best first:`);
    options.forEach((option, index) => {
      lines.push(`  ${String(index + 1).padStart(2)}. ${option.staffName.padEnd(12)} ${String(option.projectedHours).padStart(5)}h of ${option.maxHours}h cap   ${option.rationale}`);
      if (option.notes.length > 0) lines.push(`      ${option.notes.join(' · ')}`);
    });
  }

  const grouped = new Map<string, string[]>();
  for (const rejection of rejections) {
    grouped.set(rejection.code, [...(grouped.get(rejection.code) ?? []), rejection.staffName]);
  }
  if (grouped.size > 0) {
    lines.push('', `Cannot work it (${rejections.length}):`);
    for (const [code, names] of [...grouped.entries()].sort((a, b) => b[1].length - a[1].length)) {
      lines.push(`  ${code.padEnd(22)} ${names.join(', ')}`);
    }
  }

  console.log(lines.join('\n'));
  if (options.length === 0) process.exitCode = 1;
}

main();
