# Church House Portal

Booking and pre-order portal for **Church House Banbury**, plus the staff
rota engine that schedules the team behind it.

## What is here today

| | |
| --- | --- |
| `rota/` | Shift-scheduling engine — roles, sign-off, constraints, the router, output |
| `docs/ROTA_SPEC.md` | Architecture and the data contract to build a UI against |
| `docs/CAPABILITY_MATRIX.md` | Generated: who is signed off for what, and where cover is thin |
| `docs/drafts/` | Earlier sketches, including the booking form draft |
| `out/` | Generated rotas (gitignored) |

The booking portal itself has not been built yet.

---

## The rota engine

Give it a team and a set of shifts; it returns a costed, legal week — or tells
you exactly why it could not fill something.

```bash
npm install                                    # typescript, for typechecking only
npm run rota -- --week 2026-08-24 --out out
```

```
Week commencing 2026-08-24
  required shifts filled : 67/68 (99%)
  shifts rostered        : 72
  paid hours             : 500.5
  wage cost              : £7420.81
  breaches / warnings    : 1 / 1
  written                : out/rota-2026-08-24.md, .csv, .json, .html
```

Four outputs per run: a manager's markdown briefing, a CSV for payroll, the
full JSON for any UI, and an HTML board to print or send to staff.

### What it enforces

Hard rules — the engine leaves a shift **empty** rather than break one:

- nobody is rostered into a role they are not signed off for
- no double shifts, and no overlapping shifts
- at least 11 hours of rest between shifts, measured across midnight correctly
- 48 hours a week maximum, plus each person's own contract cap
- contract limits on days per week and days in a row
- declared availability: days off, weekends-only, earliest start, latest finish
- certifications, where a role needs one — the door needs the SIA badge
- a key holder on every shift that opens up or locks up

Soft preferences shape the rest: hours pulled towards each contract, the
all-rounders held in reserve for the slots only they can fill, seniority on
critical cover, weekends spread around, and nobody put on the pot wash who
should be running the pass.

### Sign-off, not job titles

Who can work what is data, not code. `rota/data/team.json` lists each person's
roles, using packs (`KITCHEN_ALL`, `FOH_ALL`, `BAR_ALL`, `MANAGEMENT_ALL`) for
the common cases and explicit lists for everyone else:

- **Joey** and **Dominic** — the two most senior. Every management, bar and
  floor role between them.
- **Ella**, **Carla**, **Eli**, **Nef** — duty and bar management, plus bar and
  floor cover.
- **Lakpa** — food running, host, waitress. Those three, nothing else.
- **Maria** — food running and glass collecting. Those two, nothing else.
- **Oli** and **Rahul** — the kitchen, head chef down to pot wash.
- **Samir**, **Zain**, **Christopher** — chefs, dropping to commis or pot wash.
- **Hasan** — pot wash. **Ali** — the door. **John** — bar and floor, weekends.

Regenerate the full grid after any change:

```bash
node rota/src/io/matrix.ts > docs/CAPABILITY_MATRIX.md
```

It also reports where cover is thin. Right now four roles have two people or
fewer behind them: General Manager, Head Chef, Kitchen Lead, and Security —
which has exactly one.

### Every gap explains itself

An uncovered shift is never just blank:

```
FRI 28 Aug 09:00-17:00 — Waiter / Waitress
  blocked by: NO_SKILL x8, DOUBLE_SHIFT x4, INSUFFICIENT_REST x2,
              MAX_DAYS_PER_WEEK x1, OUTSIDE_ALLOWED_DAYS x1
  closest to available: Joey (already on Bartender 16:00-00:00 that day);
                        Dominic (already on Duty Manager 16:00-00:00 that day);
                        Ella (already on 5 days (max 5))
```

That one is a real finding rather than a scheduling failure: six people can
manage and only three cannot, so the floor bench runs out before the week does.
Signing one more person off to wait on tables closes it.

### When someone calls in sick

```bash
npm run cover -- --absent samir --date 2026-08-27
```

```
Cover for Samir — 27 Aug

THU 27 Aug · 16:00–23:00 · Kitchen Porter / Potwash
  NOBODY AVAILABLE
    blocked by: NO_SKILL x10, INSUFFICIENT_REST x2, DOUBLE_SHIFT x2, MAX_DAYS_PER_WEEK x1
    Oli: only 10.0h rest around 2026-08-28 09:00-17:00 (min 11h)
    Rahul: already on Kitchen Lead 11:00-17:00 that day
    Zain: only 10.0h rest around 2026-08-28 09:00-17:00 (min 11h)
```

It rebuilds the week as it currently stands, takes that person's shifts back
out, and re-runs the router over just those slots — so every name it offers
already fits around what everyone else is carrying. Each option shows the hours
it would take them to and flags anything a manager should know before ringing
round: over target, a tight turnaround, their fifth day, a step up in role.

Where more than one shift needs covering it also prints a **ring-round order**
that works as a set. Those picks are checked together, so it will not offer the
same part-timer for two shifts that would put them over their cap — something
the per-shift lists cannot see on their own.

`--from`/`--to` covers a holiday rather than one day, and `--rota <file>` works
from a saved rota if you have hand-edited one. `--json` for piping.

### Changing cover levels

Edit the `min` and `max` headcounts in `rota/data/shifts.json`. No code change.

---

## Development

```bash
npm run check      # typecheck + tests
npm test           # 31 tests over the constraint and cover rules
npm run typecheck
```

Node 22.18+ runs the TypeScript directly — there is no build step and no
runtime dependency. The engine is pure: no framework, no database, no network,
so it drops into a Next.js route, a worker, or a CLI unchanged.

See [`docs/ROTA_SPEC.md`](docs/ROTA_SPEC.md) for the architecture, the data
contracts, and the list of placeholder data that needs confirming before
anyone is paid from these numbers.
