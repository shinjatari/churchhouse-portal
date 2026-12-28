import { ROLES } from '../domain/roles.ts';
import { dayCodeOf, formatShortDate, weekDates } from '../domain/time.ts';
import { formatMoney } from '../engine/cost.ts';
import type { Assignment, Rota, RotaConfig, StaffMember } from '../domain/types.ts';

const DAY_FULL: Record<string, string> = {
  MON: 'Monday', TUE: 'Tuesday', WED: 'Wednesday', THU: 'Thursday',
  FRI: 'Friday', SAT: 'Saturday', SUN: 'Sunday',
};

function esc(value: string): string {
  return value
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

const STYLES = `
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo+Narrow:wght@500;600;700&family=IBM+Plex+Mono:wght@400;500;600&family=Source+Sans+3:ital,wght@0,400;0,600;1,400&display=swap">
<style>
:root {
  --ground: #f2f5f3; --surface: #ffffff; --surface-2: #e8ede9;
  --ink: #16201c; --ink-2: #4a5852; --ink-3: #7a8781; --line: #d4dcd7;
  --accent: #2f5d50; --accent-soft: #dce8e3;
  --brass: #8f6620; --brass-soft: #f1e6cf;
  --critical: #9d2117; --critical-soft: #f7e1de;
  --warn: #75500a; --warn-soft: #f5e9d1;
  --floor: #2a5370; --floor-soft: #dde7ee;
  --kitchen: #86482a; --kitchen-soft: #f2e2d8;
  --security: #474070; --security-soft: #e2e0ee;
  --display: "Archivo Narrow", "Arial Narrow", system-ui, sans-serif;
  --body: "Source Sans 3", system-ui, -apple-system, sans-serif;
  --mono: "IBM Plex Mono", ui-monospace, "SFMono-Regular", monospace;
  --radius: 3px;
}
:root:not([data-theme="light"]) { color-scheme: light dark; }
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) {
    --ground: #0f1512; --surface: #161f1b; --surface-2: #1e2924;
    --ink: #e7eee9; --ink-2: #a6b5ae; --ink-3: #76857d; --line: #2a3732;
    --accent: #7dbda7; --accent-soft: #1d2e28;
    --brass: #d0a459; --brass-soft: #2a2317;
    --critical: #ef9289; --critical-soft: #331916;
    --warn: #ddb162; --warn-soft: #2c2312;
    --floor: #83b2d2; --floor-soft: #16242e;
    --kitchen: #d4996f; --kitchen-soft: #2b1e16;
    --security: #a7a0d2; --security-soft: #1f1d2c;
  }
}
:root[data-theme="dark"] {
  --ground: #0f1512; --surface: #161f1b; --surface-2: #1e2924;
  --ink: #e7eee9; --ink-2: #a6b5ae; --ink-3: #76857d; --line: #2a3732;
  --accent: #7dbda7; --accent-soft: #1d2e28;
  --brass: #d0a459; --brass-soft: #2a2317;
  --critical: #ef9289; --critical-soft: #331916;
  --warn: #ddb162; --warn-soft: #2c2312;
  --floor: #83b2d2; --floor-soft: #16242e;
  --kitchen: #d4996f; --kitchen-soft: #2b1e16;
  --security: #a7a0d2; --security-soft: #1f1d2c;
  color-scheme: dark;
}

* { box-sizing: border-box; }
body {
  margin: 0; background: var(--ground); color: var(--ink);
  font-family: var(--body); font-size: 16px; line-height: 1.55;
  -webkit-font-smoothing: antialiased;
}
.wrap { max-width: 1180px; margin: 0 auto; padding: 40px 24px 72px; display: flex; flex-direction: column; gap: 40px; }

.masthead { display: flex; flex-direction: column; gap: 6px; border-bottom: 2px solid var(--ink); padding-bottom: 18px; }
.eyebrow {
  font-family: var(--display); font-weight: 600; font-size: 0.78rem;
  letter-spacing: 0.16em; text-transform: uppercase; color: var(--brass);
}
h1 {
  font-family: var(--display); font-weight: 700; font-size: clamp(2.1rem, 5vw, 3.1rem);
  line-height: 1.05; margin: 0; text-wrap: balance; letter-spacing: -0.01em;
}
.masthead .sub { font-family: var(--mono); font-size: 0.8rem; color: var(--ink-3); }

.stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(168px, 1fr)); gap: 1px; background: var(--line); border: 1px solid var(--line); }
.stat { background: var(--surface); padding: 16px 18px; display: flex; flex-direction: column; gap: 2px; }
.stat dt { font-family: var(--display); font-size: 0.72rem; letter-spacing: 0.14em; text-transform: uppercase; color: var(--ink-3); margin: 0; }
.stat dd { margin: 0; font-family: var(--mono); font-weight: 600; font-size: 1.55rem; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; }
.stat .note { font-size: 0.8rem; color: var(--ink-3); }
.stat.is-critical dd { color: var(--critical); }
.stat.is-good dd { color: var(--accent); }

section { display: flex; flex-direction: column; gap: 14px; }
h2 {
  font-family: var(--display); font-weight: 700; font-size: 1.32rem; margin: 0;
  letter-spacing: 0.01em; display: flex; align-items: baseline; gap: 10px;
}
h2 .count { font-family: var(--mono); font-size: 0.78rem; font-weight: 500; color: var(--ink-3); }
h3 {
  font-family: var(--display); font-weight: 600; font-size: 1rem; margin: 0;
  letter-spacing: 0.06em; text-transform: uppercase; color: var(--ink-2);
}

.alert { border-left: 3px solid; padding: 13px 16px; display: flex; flex-direction: column; gap: 5px; background: var(--surface); }
.alert.critical { border-color: var(--critical); background: var(--critical-soft); }
.alert.warn { border-color: var(--warn); background: var(--warn-soft); }
.alert .code { font-family: var(--mono); font-size: 0.72rem; letter-spacing: 0.05em; text-transform: uppercase; }
.alert.critical .code { color: var(--critical); }
.alert.warn .code { color: var(--warn); }
.alert p { margin: 0; font-size: 0.93rem; }
.alerts { display: flex; flex-direction: column; gap: 8px; }

.scroller { overflow-x: auto; border: 1px solid var(--line); background: var(--surface); }
table { border-collapse: collapse; width: 100%; font-size: 0.88rem; }
th, td { text-align: left; padding: 9px 12px; border-bottom: 1px solid var(--line); vertical-align: top; }
thead th {
  font-family: var(--display); font-size: 0.74rem; letter-spacing: 0.1em; text-transform: uppercase;
  color: var(--ink-2); background: var(--surface-2); position: sticky; top: 0; white-space: nowrap;
}
tbody tr:last-child td { border-bottom: none; }
td.num, th.num { font-family: var(--mono); font-variant-numeric: tabular-nums; text-align: right; white-space: nowrap; }
.name { font-weight: 600; white-space: nowrap; }
.role-tag { font-family: var(--display); font-size: 0.76rem; letter-spacing: 0.07em; text-transform: uppercase; color: var(--ink-3); display: block; }

.grid-table td { min-width: 132px; }
.grid-table th:first-child, .grid-table td:first-child { position: sticky; left: 0; background: var(--surface); z-index: 1; min-width: 116px; }
.grid-table thead th:first-child { background: var(--surface-2); z-index: 2; }
.grid-table tr.duty td, .grid-table tr.duty th { background: var(--accent-soft); }
.grid-table tr.duty td:first-child { background: var(--accent-soft); }
.grid-table .empty { color: var(--ink-3); font-family: var(--mono); }

.chip { display: block; border-left: 3px solid var(--ink-3); padding: 3px 8px; background: var(--surface-2); margin-bottom: 4px; }
.chip:last-child { margin-bottom: 0; }
.chip .time { font-family: var(--mono); font-size: 0.76rem; font-variant-numeric: tabular-nums; display: block; color: var(--ink-2); }
.chip .role { font-size: 0.84rem; font-weight: 600; display: block; }
.chip.d-MANAGEMENT { border-color: var(--accent); background: var(--accent-soft); }
.chip.d-BAR { border-color: var(--brass); background: var(--brass-soft); }
.chip.d-FLOOR { border-color: var(--floor); background: var(--floor-soft); }
.chip.d-KITCHEN { border-color: var(--kitchen); background: var(--kitchen-soft); }
.chip.d-SECURITY { border-color: var(--security); background: var(--security-soft); }
.chip.gap { border: 1px dashed var(--critical); border-left: 3px solid var(--critical); background: var(--critical-soft); color: var(--critical); }

.legend { display: flex; flex-wrap: wrap; gap: 6px 18px; font-size: 0.8rem; color: var(--ink-2); }
.legend span { display: inline-flex; align-items: center; gap: 7px; }
.swatch { width: 11px; height: 11px; border-left: 3px solid; display: inline-block; }
.swatch.d-MANAGEMENT { border-color: var(--accent); background: var(--accent-soft); }
.swatch.d-BAR { border-color: var(--brass); background: var(--brass-soft); }
.swatch.d-FLOOR { border-color: var(--floor); background: var(--floor-soft); }
.swatch.d-KITCHEN { border-color: var(--kitchen); background: var(--kitchen-soft); }
.swatch.d-SECURITY { border-color: var(--security); background: var(--security-soft); }

.days { display: grid; grid-template-columns: repeat(auto-fit, minmax(304px, 1fr)); gap: 16px; }
.day { border: 1px solid var(--line); background: var(--surface); display: flex; flex-direction: column; }
.day header { padding: 11px 14px; border-bottom: 1px solid var(--line); background: var(--surface-2); display: flex; justify-content: space-between; align-items: baseline; gap: 10px; }
.day header .d { font-family: var(--display); font-weight: 700; font-size: 0.98rem; letter-spacing: 0.05em; text-transform: uppercase; }
.day header .t { font-family: var(--mono); font-size: 0.76rem; color: var(--ink-3); font-variant-numeric: tabular-nums; }
.day table { font-size: 0.84rem; }
.day td, .day th { padding: 7px 14px; }

.meter { display: block; height: 6px; background: var(--surface-2); border: 1px solid var(--line); position: relative; min-width: 92px; }
.meter i { display: block; height: 100%; background: var(--accent); }
.meter i.over { background: var(--warn); }
.meter b { position: absolute; top: -2px; bottom: -2px; width: 1px; background: var(--ink-2); }

footer { border-top: 1px solid var(--line); padding-top: 18px; color: var(--ink-3); font-size: 0.84rem; display: flex; flex-direction: column; gap: 7px; }
footer strong { color: var(--ink-2); }
a { color: var(--accent); }
:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
@media print {
  body { background: #fff; }
  .wrap { padding: 0; gap: 22px; }
  .scroller { overflow: visible; }
}
</style>`;

function chip(assignment: Assignment): string {
  const department = ROLES[assignment.role].department;
  return `<span class="chip d-${department}"><span class="time">${esc(assignment.start)}–${esc(assignment.end)}</span><span class="role">${esc(assignment.roleLabel)}</span></span>`;
}

function statTiles(rota: Rota, config: RotaConfig): string {
  const breaches = rota.violations.filter((v) => v.severity === 'BREACH').length;
  const tiles = [
    {
      label: 'Cover', value: `${Math.round(rota.summary.fillRate * 100)}%`,
      note: `${rota.summary.filledRequiredSlots} of ${rota.summary.requiredSlots} required shifts`,
      tone: rota.summary.fillRate === 1 ? 'is-good' : 'is-critical',
    },
    { label: 'Shifts', value: String(rota.assignments.length), note: `${rota.summary.byStaff.filter((s) => s.shifts > 0).length} people rostered`, tone: '' },
    { label: 'Paid hours', value: rota.summary.totalPaidHours.toFixed(1), note: 'after unpaid breaks', tone: '' },
    { label: 'Wage cost', value: formatMoney(rota.summary.totalCost, config), note: 'indicative rates', tone: '' },
    { label: 'Breaches', value: String(breaches), note: breaches === 0 ? 'rota is compliant' : 'resolve before publishing', tone: breaches === 0 ? 'is-good' : 'is-critical' },
  ];
  return `<dl class="stats">${tiles
    .map((t) => `<div class="stat ${t.tone}"><dt>${esc(t.label)}</dt><dd>${esc(t.value)}</dd><span class="note">${esc(t.note)}</span></div>`)
    .join('')}</dl>`;
}

function alertsBlock(rota: Rota): string {
  if (rota.violations.length === 0) {
    return `<div class="alert"><span class="code">All clear</span><p>Every required shift is covered and no working-time rule is breached.</p></div>`;
  }
  const items = rota.violations.map((violation) => {
    const tone = violation.severity === 'BREACH' ? 'critical' : 'warn';
    const who = violation.staffName ? `${violation.staffName} — ` : '';
    return `<div class="alert ${tone}"><span class="code">${esc(violation.code.replace(/_/g, ' '))}</span><p>${esc(who + violation.detail)}</p></div>`;
  });
  return `<div class="alerts">${items.join('')}</div>`;
}

function weekGrid(rota: Rota, team: StaffMember[]): string {
  const dates = weekDates(rota.weekStart);
  const head = ['Staff', ...dates.map((d) => `${DAY_FULL[dayCodeOf(d)].slice(0, 3)} ${formatShortDate(d)}`)];

  const dutyCells = dates.map((date) => {
    const managers = rota.assignments.filter((a) => a.date === date && ROLES[a.role].isManager);
    return managers.length === 0
      ? '<td class="empty">—</td>'
      : `<td>${managers.map((a) => `<span class="chip d-MANAGEMENT"><span class="time">${esc(a.start)}–${esc(a.end)}</span><span class="role">${esc(a.staffName)}</span></span>`).join('')}</td>`;
  });

  const gapCells = dates.map((date) => {
    const gaps = rota.gaps.filter((gap) => gap.slot.date === date);
    return gaps.length === 0
      ? ''
      : gaps.map((gap) => `<span class="chip gap"><span class="time">${esc(gap.slot.start)}–${esc(gap.slot.end)}</span><span class="role">${esc(ROLES[gap.slot.role].label)} — uncovered</span></span>`).join('');
  });

  const staffRows = team
    .map((staff) => {
      const cells = dates.map((date) => {
        const shifts = rota.assignments.filter((a) => a.staffId === staff.id && a.date === date);
        return shifts.length === 0 ? '<td class="empty">—</td>' : `<td>${shifts.map(chip).join('')}</td>`;
      });
      const worked = rota.summary.byStaff.find((s) => s.staffId === staff.id);
      return `<tr><td><span class="name">${esc(staff.name)}</span><span class="role-tag">${esc(ROLES[staff.primaryRole].label)} · ${(worked?.paidHours ?? 0).toFixed(1)}h</span></td>${cells.join('')}</tr>`;
    })
    .join('');

  const gapRow = gapCells.some((c) => c !== '')
    ? `<tr><td><span class="name">Uncovered</span><span class="role-tag">needs filling</span></td>${gapCells.map((c) => (c === '' ? '<td class="empty">—</td>' : `<td>${c}</td>`)).join('')}</tr>`
    : '';

  return `<div class="scroller"><table class="grid-table"><thead><tr>${head
    .map((h) => `<th>${esc(h)}</th>`)
    .join('')}</tr></thead><tbody><tr class="duty"><td><span class="name">Duty Manager</span><span class="role-tag">person in charge</span></td>${dutyCells.join('')}</tr>${gapRow}${staffRows}</tbody></table></div>`;
}

function dayCards(rota: Rota, config: RotaConfig): string {
  const cards = weekDates(rota.weekStart).map((date) => {
    const day = rota.assignments.filter((a) => a.date === date);
    const hours = day.reduce((sum, a) => sum + a.paidHours, 0);
    const cost = day.reduce((sum, a) => sum + a.cost, 0);
    const rows = day.length === 0
      ? '<tr><td colspan="3" class="empty">Nobody rostered.</td></tr>'
      : day
          .map((a) => `<tr><td><span class="name">${esc(a.staffName)}</span><span class="role-tag">${esc(a.roleLabel)}</span></td><td class="num">${esc(a.start)}–${esc(a.end)}</td><td class="num">${a.paidHours.toFixed(2)}h</td></tr>`)
          .join('');
    return `<article class="day"><header><span class="d">${esc(DAY_FULL[dayCodeOf(date)])} ${esc(formatShortDate(date))}</span><span class="t">${hours.toFixed(1)}h · ${esc(formatMoney(cost, config))}</span></header><div class="scroller"><table><tbody>${rows}</tbody></table></div></article>`;
  });
  return `<div class="days">${cards.join('')}</div>`;
}

function hoursTable(rota: Rota, config: RotaConfig): string {
  const rows = rota.summary.byStaff
    .map((row) => {
      const percent = Math.min(row.utilisation * 100, 140);
      const over = row.paidHours > row.targetHours;
      const targetMark = Math.min((row.targetHours / Math.max(row.maxHours, 1)) * 100, 100);
      return `<tr>
        <td><span class="name">${esc(row.staffName)}</span></td>
        <td class="num">${row.shifts}</td>
        <td class="num">${row.daysWorked}</td>
        <td class="num">${row.paidHours.toFixed(2)}</td>
        <td class="num">${row.targetHours}</td>
        <td class="num">${row.maxHours}</td>
        <td><span class="meter"><i class="${over ? 'over' : ''}" style="width:${Math.min(percent, 100).toFixed(0)}%"></i><b style="left:${targetMark.toFixed(0)}%"></b></span></td>
        <td class="num">${esc(formatMoney(row.cost, config))}</td>
      </tr>`;
    })
    .join('');
  return `<div class="scroller"><table><thead><tr><th>Staff</th><th class="num">Shifts</th><th class="num">Days</th><th class="num">Paid h</th><th class="num">Target</th><th class="num">Cap</th><th>Against cap</th><th class="num">Cost</th></tr></thead><tbody>${rows}<tr><td><span class="name">Total</span></td><td class="num">${rota.assignments.length}</td><td class="num"></td><td class="num">${rota.summary.totalPaidHours.toFixed(2)}</td><td class="num"></td><td class="num"></td><td></td><td class="num">${esc(formatMoney(rota.summary.totalCost, config))}</td></tr></tbody></table></div>`;
}

const LEGEND = ['MANAGEMENT', 'BAR', 'FLOOR', 'KITCHEN', 'SECURITY'];

/** The staff-facing board: everything a manager needs before publishing. */
export function renderHtmlFragment(rota: Rota, team: StaffMember[], config: RotaConfig): string {
  const range = `${formatShortDate(rota.weekStart)} – ${formatShortDate(rota.weekEnd)}`;
  return `<title>Church House Rota</title>
${STYLES}
<div class="wrap">
  <header class="masthead">
    <span class="eyebrow">Church House Banbury</span>
    <h1>Rota · ${esc(range)}</h1>
    <span class="sub">Week commencing ${esc(rota.weekStart)} · generated ${esc(rota.generatedAt.slice(0, 16).replace('T', ' '))} UTC</span>
  </header>

  ${statTiles(rota, config)}

  <section>
    <h2>Before you publish <span class="count">${rota.violations.length} item${rota.violations.length === 1 ? '' : 's'}</span></h2>
    ${alertsBlock(rota)}
  </section>

  <section>
    <h2>The week</h2>
    <div class="legend">${LEGEND.map((d) => `<span><i class="swatch d-${d}"></i>${esc(d.charAt(0) + d.slice(1).toLowerCase())}</span>`).join('')}</div>
    ${weekGrid(rota, team)}
  </section>

  <section>
    <h2>Day by day</h2>
    ${dayCards(rota, config)}
  </section>

  <section>
    <h2>Hours and cost</h2>
    ${hoursTable(rota, config)}
  </section>

  <footer>
    <span><strong>Pay rates are placeholders.</strong> Swap the defaults in <code>rota/src/domain/roles.ts</code> for the real payroll figures before this cost line is used for anything.</span>
    <span><strong>Rules enforced:</strong> no double shifts · ${config.minRestHours}h minimum rest · ${config.legalMaxWeeklyHours}h weekly cap · contract hour and day limits · role sign-off and certification checks.</span>
  </footer>
</div>`;
}

export function renderHtmlDocument(rota: Rota, team: StaffMember[], config: RotaConfig): string {
  return `<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
</head>
<body>
${renderHtmlFragment(rota, team, config)}
</body>
</html>`;
}
