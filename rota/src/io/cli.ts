import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_CONFIG } from '../domain/config.ts';
import { isValidIsoDate, weekStartFor } from '../domain/time.ts';
import { generateRota } from '../engine/index.ts';
import { loadShiftTemplates, loadTeam } from '../engine/load.ts';
import { formatMoney } from '../engine/cost.ts';
import { renderCsv, renderMarkdown } from './render.ts';
import { renderHtmlDocument } from './render-html.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const DATA = resolve(HERE, '../../data');

interface Args {
  week: string;
  out: string;
  team: string;
  shifts: string;
  quiet: boolean;
}

function parseArgs(argv: string[]): Args {
  const args: Args = {
    week: new Date().toISOString().slice(0, 10),
    out: 'out',
    team: join(DATA, 'team.json'),
    shifts: join(DATA, 'shifts.json'),
    quiet: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    const value = argv[i + 1];
    switch (flag) {
      case '--week': args.week = value; i += 1; break;
      case '--out': args.out = value; i += 1; break;
      case '--team': args.team = value; i += 1; break;
      case '--shifts': args.shifts = value; i += 1; break;
      case '--quiet': args.quiet = true; break;
      case '--help':
        console.log(USAGE);
        process.exit(0);
        break;
      default:
        if (flag.startsWith('--')) throw new Error(`Unknown flag: ${flag}\n${USAGE}`);
    }
  }

  if (!isValidIsoDate(args.week)) throw new Error(`--week must be yyyy-mm-dd, got: ${args.week}`);
  return args;
}

const USAGE = `Usage: npm run rota -- [options]

  --week   yyyy-mm-dd   any date in the target week (default: today)
  --out    dir          output directory (default: out)
  --team   file         team skill matrix (default: rota/data/team.json)
  --shifts file         shift templates (default: rota/data/shifts.json)
  --quiet               write files without printing the summary

Writes rota-<week>.md, .csv, .json and .html, and exits non-zero if any
required shift is left uncovered.`;

function main(): void {
  const args = parseArgs(process.argv.slice(2));
  const team = loadTeam(args.team);
  const templates = loadShiftTemplates(args.shifts);
  const weekStart = weekStartFor(args.week);

  const rota = generateRota({ weekStart, team, templates, config: DEFAULT_CONFIG });

  mkdirSync(args.out, { recursive: true });
  const stem = join(args.out, `rota-${weekStart}`);
  writeFileSync(`${stem}.md`, `${renderMarkdown(rota, team, DEFAULT_CONFIG)}\n`);
  writeFileSync(`${stem}.csv`, `${renderCsv(rota)}\n`);
  writeFileSync(`${stem}.json`, `${JSON.stringify(rota, null, 2)}\n`);
  writeFileSync(`${stem}.html`, `${renderHtmlDocument(rota, team, DEFAULT_CONFIG)}\n`);

  if (!args.quiet) {
    const breaches = rota.violations.filter((v) => v.severity === 'BREACH').length;
    const warnings = rota.violations.filter((v) => v.severity === 'WARNING').length;
    console.log(`Week commencing ${weekStart}`);
    console.log(`  required shifts filled : ${rota.summary.filledRequiredSlots}/${rota.summary.requiredSlots} (${Math.round(rota.summary.fillRate * 100)}%)`);
    console.log(`  shifts rostered        : ${rota.assignments.length}`);
    console.log(`  paid hours             : ${rota.summary.totalPaidHours.toFixed(1)}`);
    console.log(`  wage cost              : ${formatMoney(rota.summary.totalCost, DEFAULT_CONFIG)}`);
    console.log(`  breaches / warnings    : ${breaches} / ${warnings}`);
    console.log(`  written                : ${stem}.md, .csv, .json, .html`);
  }

  if (rota.gaps.length > 0) process.exitCode = 1;
}

main();
