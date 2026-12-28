import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_CONFIG } from '../domain/config.ts';
import { dayCodeOf, formatShortDate, isValidIsoDate, weekDates, weekStartFor } from '../domain/time.ts';
import { findCover, type CoverReport } from '../engine/backfill.ts';
import { generateRota } from '../engine/index.ts';
import { loadShiftTemplates, loadTeam } from '../engine/load.ts';
import type { Assignment, Rota } from '../domain/types.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const DATA = resolve(HERE, '../../data');

const USAGE = `Usage: npm run cover -- --absent <staff-id> [options]

  --absent <id>     who has dropped out (required), e.g. samir
  --date   <date>   the single day they are off (yyyy-mm-dd)
  --from   <date>   first day off, for a longer absence
  --to     <date>   last day off
  --week   <date>   any date in the rota week (default: today)
  --rota   <file>   a saved rota-<week>.json to work from
                    (default: regenerate the week from the data files)
  --team   <file>   team file (default: rota/data/team.json)
  --shifts <file>   shift templates (default: rota/data/shifts.json)
  --json            print the report as JSON instead of a briefing

With no --date/--from/--to, it covers every shift they have that week.
Exits non-zero if any shift has nobody available.`;

interface Args {
  absent: string;
  week: string;
  date?: string;
  from?: string;
  to?: string;
  rota?: string;
  team: string;
  shifts: string;
  json: boolean;
}

function parseArgs(argv: string[]): Args {
  const args: Args = {
    absent: '',
    week: new Date().toISOString().slice(0, 10),
    team: join(DATA, 'team.json'),
    shifts: join(DATA, 'shifts.json'),
    json: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    const value = argv[i + 1];
    switch (flag) {
      case '--absent': args.absent = value; i += 1; break;
      case '--week': args.week = value; i += 1; break;
      case '--date': args.date = value; i += 1; break;
      case '--from': args.from = value; i += 1; break;
      case '--to': args.to = value; i += 1; break;
      case '--rota': args.rota = value; i += 1; break;
      case '--team': args.team = value; i += 1; break;
      case '--shifts': args.shifts = value; i += 1; break;
      case '--json': args.json = true; break;
      case '--help': console.log(USAGE); process.exit(0); break;
      default:
        if (flag.startsWith('--')) throw new Error(`Unknown flag: ${flag}\n\n${USAGE}`);
    }
  }

  if (!args.absent) throw new Error(`--absent is required\n\n${USAGE}`);
  for (const [name, value] of [['--week', args.week], ['--date', args.date], ['--from', args.from], ['--to', args.to]] as const) {
    if (value && !isValidIsoDate(value)) throw new Error(`${name} must be yyyy-mm-dd, got: ${value}`);
  }
  if ((args.from && !args.to) || (args.to && !args.from)) {
    throw new Error('--from and --to must be given together');
  }
  return args;
}

function datesInScope(args: Args, weekStart: string): string[] | undefined {
  if (args.date) return [args.date];
  if (args.from && args.to) {
    if (args.from > args.to) throw new Error('--from must not be after --to');
    return weekDates(weekStart).filter((date) => date >= args.from! && date <= args.to!);
  }
  return undefined;
}

function describeShift(assignment: Assignment): string {
  return `${dayCodeOf(assignment.date)} ${formatShortDate(assignment.date)} · ${assignment.start}–${assignment.end} · ${assignment.roleLabel}`;
}

function briefing(report: CoverReport): string {
  const lines: string[] = [];
  const scope = report.dates.length === 7 ? 'the whole week' : report.dates.map(formatShortDate).join(', ');
  lines.push(`Cover for ${report.absent.name} — ${scope}`, '');

  if (report.shifts.length === 0) {
    lines.push(`${report.absent.name} is not rostered on ${scope}. Nothing to cover.`);
    return lines.join('\n');
  }

  for (const shift of report.shifts) {
    lines.push(describeShift(shift.assignment));

    if (shift.options.length === 0) {
      const counts = new Map<string, number>();
      for (const rejection of shift.blocked) counts.set(rejection.code, (counts.get(rejection.code) ?? 0) + 1);
      lines.push('  NOBODY AVAILABLE');
      lines.push(`    blocked by: ${[...counts.entries()].sort((a, b) => b[1] - a[1]).map(([c, n]) => `${c} x${n}`).join(', ')}`);
      const closest = shift.blocked.filter((r) => r.code !== 'NO_SKILL' && r.code !== 'MISSING_CERTIFICATION').slice(0, 3);
      for (const near of closest) lines.push(`    ${near.staffName}: ${near.detail}`);
      lines.push('');
      continue;
    }

    shift.options.forEach((option, index) => {
      const marker = index === 0 ? '  1.' : `  ${index + 1}.`;
      lines.push(`${marker} ${option.staffName} — ${option.projectedHours}h of ${option.maxHours}h cap`);
      if (option.notes.length > 0) lines.push(`      ${option.notes.join(' · ')}`);
    });
    lines.push('');
  }

  if (report.suggestion.length > 0) {
    lines.push('Ring round in this order — these work together, nobody clashes:');
    for (const pick of report.suggestion) {
      const shift = report.shifts.find((s) => s.slot.id === pick.slotId);
      if (shift) lines.push(`  ${describeShift(shift.assignment)} → ${pick.staffName}`);
    }
    lines.push('');
  }
  if (report.unresolved.length > 0) {
    lines.push(`${report.unresolved.length} shift(s) have nobody available — see above.`);
  }
  return lines.join('\n').trimEnd();
}

function main(): void {
  const args = parseArgs(process.argv.slice(2));
  const team = loadTeam(args.team);
  const templates = loadShiftTemplates(args.shifts);
  const weekStart = weekStartFor(args.week);

  let assignments: Assignment[];
  if (args.rota) {
    if (!existsSync(args.rota)) throw new Error(`No such rota file: ${args.rota}`);
    const saved = JSON.parse(readFileSync(args.rota, 'utf8')) as Rota;
    if (weekStartFor(saved.weekStart) !== weekStart) {
      throw new Error(`${args.rota} is for week ${saved.weekStart}, not ${weekStart}`);
    }
    assignments = saved.assignments;
  } else {
    assignments = generateRota({ weekStart, team, templates, config: DEFAULT_CONFIG }).assignments;
  }

  const report = findCover({
    weekStart, team, templates, assignments,
    absentId: args.absent,
    dates: datesInScope(args, weekStart),
    config: DEFAULT_CONFIG,
  });

  console.log(args.json ? JSON.stringify(report, null, 2) : briefing(report));

  const stuck = report.shifts.filter((shift) => shift.options.length === 0).length;
  if (stuck > 0) process.exitCode = 1;
}

main();
