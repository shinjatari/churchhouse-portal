import { formatMoney } from '../engine/cost.ts';
import { ROLES } from '../domain/roles.ts';
import { DAY_CODES, dayCodeOf, formatShortDate, weekDates } from '../domain/time.ts';
import type { Assignment, Rota, RotaConfig, StaffMember } from '../domain/types.ts';

const EM_DASH = '—';

function cell(assignments: Assignment[]): string {
  if (assignments.length === 0) return EM_DASH;
  return assignments.map((a) => `${a.start}-${a.end} ${a.roleLabel}`).join('<br>');
}

function index(rota: Rota): Map<string, Assignment[]> {
  const map = new Map<string, Assignment[]>();
  for (const assignment of rota.assignments) {
    const key = `${assignment.staffId}:${assignment.date}`;
    map.set(key, [...(map.get(key) ?? []), assignment]);
  }
  return map;
}

/** The at-a-glance grid: one row per person, one column per day. */
export function renderGrid(rota: Rota, team: StaffMember[]): string {
  const dates = weekDates(rota.weekStart);
  const byCell = index(rota);
  const header = ['Staff', ...dates.map((d) => `${dayCodeOf(d)} ${formatShortDate(d)}`)];
  const lines = [`| ${header.join(' | ')} |`, `| ${header.map(() => '---').join(' | ')} |`];

  const dutyRow = dates.map((date) => {
    const managers = rota.assignments.filter(
      (a) => a.date === date && ROLES[a.role].isManager,
    );
    return managers.length === 0
      ? EM_DASH
      : managers.map((a) => `${a.staffName} (${a.start}-${a.end})`).join('<br>');
  });
  lines.push(`| **Duty Manager** | ${dutyRow.join(' | ')} |`);

  const rostered = team.filter((staff) => rota.assignments.some((a) => a.staffId === staff.id));
  const unrostered = team.filter((staff) => !rota.assignments.some((a) => a.staffId === staff.id));

  for (const staff of rostered) {
    const cells = dates.map((date) => cell(byCell.get(`${staff.id}:${date}`) ?? []));
    lines.push(`| ${staff.name} | ${cells.join(' | ')} |`);
  }
  for (const staff of unrostered) {
    lines.push(`| ${staff.name} | ${dates.map(() => EM_DASH).join(' | ')} |`);
  }
  return lines.join('\n');
}

/** Day-by-day detail in the same shape as the old spreadsheet. */
export function renderDailyDetail(rota: Rota, config: RotaConfig): string {
  const out: string[] = [];

  for (const date of weekDates(rota.weekStart)) {
    const day = rota.assignments.filter((a) => a.date === date);
    out.push(`### ${dayCodeOf(date)} ${formatShortDate(date)}`);

    if (day.length === 0) {
      out.push('', '_Nobody rostered._', '');
      continue;
    }
    out.push('', '| Employee | Role | Start | End | Hours | Cost |', '| --- | --- | --- | --- | --- | --- |');
    for (const a of day) {
      out.push(`| ${a.staffName} | ${a.roleLabel} | ${a.start} | ${a.end} | ${a.paidHours.toFixed(2)} | ${formatMoney(a.cost, config)} |`);
    }
    const hours = day.reduce((sum, a) => sum + a.paidHours, 0);
    const cost = day.reduce((sum, a) => sum + a.cost, 0);
    out.push(`| **Total** | | | | **${hours.toFixed(2)}** | **${formatMoney(cost, config)}** |`, '');
  }
  return out.join('\n');
}

export function renderStaffSummary(rota: Rota, config: RotaConfig): string {
  const lines = [
    '| Staff | Shifts | Days | Paid hours | Target | Cap | Utilisation | Cost |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |',
  ];
  for (const row of rota.summary.byStaff) {
    lines.push(
      `| ${row.staffName} | ${row.shifts} | ${row.daysWorked} | ${row.paidHours.toFixed(2)} | ${row.targetHours} | ${row.maxHours} | ${Math.round(row.utilisation * 100)}% | ${formatMoney(row.cost, config)} |`,
    );
  }
  lines.push(
    `| **Total** | ${rota.assignments.length} | | **${rota.summary.totalPaidHours.toFixed(2)}** | | | | **${formatMoney(rota.summary.totalCost, config)}** |`,
  );
  return lines.join('\n');
}

export function renderIssues(rota: Rota): string {
  const out: string[] = [];
  const breaches = rota.violations.filter((v) => v.severity === 'BREACH');
  const warnings = rota.violations.filter((v) => v.severity === 'WARNING');

  if (breaches.length === 0 && warnings.length === 0) {
    return 'No rule breaches or warnings. Every required slot is covered.';
  }
  if (breaches.length > 0) {
    out.push('**Breaches — fix before publishing**', '');
    for (const v of breaches) out.push(`- \`${v.code}\` ${v.staffName ? `${v.staffName}: ` : ''}${v.detail}`);
    out.push('');
  }
  if (warnings.length > 0) {
    out.push('**Warnings**', '');
    for (const v of warnings) out.push(`- \`${v.code}\` ${v.staffName ? `${v.staffName}: ` : ''}${v.detail}`);
  }
  return out.join('\n');
}

/** Why an unfilled slot could not be filled — the top blocking reasons. */
export function renderGaps(rota: Rota): string {
  if (rota.gaps.length === 0) return 'None.';
  const out: string[] = [];

  for (const gap of rota.gaps) {
    const counts = new Map<string, number>();
    for (const rejection of gap.rejections) {
      counts.set(rejection.code, (counts.get(rejection.code) ?? 0) + 1);
    }
    const summary = [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([code, count]) => `${code} x${count}`)
      .join(', ');
    const closest = gap.rejections
      .filter((r) => r.code !== 'NO_SKILL' && r.code !== 'MISSING_CERTIFICATION')
      .slice(0, 3)
      .map((r) => `${r.staffName} (${r.detail})`)
      .join('; ');

    out.push(
      `- **${dayCodeOf(gap.slot.date)} ${formatShortDate(gap.slot.date)} ${gap.slot.start}-${gap.slot.end} — ${ROLES[gap.slot.role].label}**`,
      `  - blocked by: ${summary}`,
    );
    if (closest) out.push(`  - closest to available: ${closest}`);
  }
  return out.join('\n');
}

export function renderMarkdown(rota: Rota, team: StaffMember[], config: RotaConfig): string {
  return [
    `# Weekly Rota — ${formatShortDate(rota.weekStart)} to ${formatShortDate(rota.weekEnd)}`,
    '',
    `Church House Banbury · generated ${rota.generatedAt.slice(0, 16).replace('T', ' ')} UTC`,
    '',
    `**Cover:** ${rota.summary.filledRequiredSlots}/${rota.summary.requiredSlots} required shifts filled (${Math.round(rota.summary.fillRate * 100)}%) · `
      + `**Hours:** ${rota.summary.totalPaidHours.toFixed(1)} · **Wage cost:** ${formatMoney(rota.summary.totalCost, config)}`,
    '',
    '## Week at a glance',
    '',
    renderGrid(rota, team),
    '',
    '## Compliance',
    '',
    renderIssues(rota),
    '',
    '## Uncovered shifts',
    '',
    renderGaps(rota),
    '',
    '## Hours and cost by person',
    '',
    renderStaffSummary(rota, config),
    '',
    '## Day by day',
    '',
    renderDailyDetail(rota, config),
  ].join('\n');
}

export function renderCsv(rota: Rota): string {
  const rows = [['Date', 'Day', 'Employee', 'Role', 'Start', 'End', 'Paid hours', 'Rate', 'Cost'].join(',')];
  for (const a of rota.assignments) {
    rows.push(
      [a.date, a.day, a.staffName, a.roleLabel, a.start, a.end, a.paidHours.toFixed(2), a.hourlyRate.toFixed(2), a.cost.toFixed(2)]
        .map((value) => (value.includes(',') ? `"${value}"` : value))
        .join(','),
    );
  }
  return rows.join('\n');
}

export { DAY_CODES };
