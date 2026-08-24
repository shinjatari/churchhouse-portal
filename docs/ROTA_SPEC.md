# Rota engine — architecture and build spec

Church House Banbury. This document is the contract between the scheduling
engine in this repo and anything built on top of it (a Bolt-generated UI, a
Warp deployment pipeline, a payroll export).

The engine is deliberately framework-free: pure TypeScript, no React, no
database, no network. Feed it two JSON files, get a validated week back.

---

## 1. The model

### Departments and roles

Five departments, seventeen roles. Every role carries a `grade` inside its
department, the certifications it requires, whether it counts as management,
and whether it can key-hold.

| Department | Roles, senior first |
| --- | --- |
| `MANAGEMENT` | General Manager · Duty Manager · Floor Manager · Bar Manager |
| `BAR` | Bartender · Barista · Barback |
| `FLOOR` | Host · Waiter/Waitress · Food Runner · Glass Collector |
| `KITCHEN` | Head Chef · Kitchen Lead · Chef · Commis Chef · Kitchen Porter |
| `SECURITY` | Security |

Grade is what lets the kitchen work the way a kitchen actually works: the
brigade covers downward, so a kitchen lead can be put on the pot wash when the
board is quiet, but the pot wash is never put on the pass.

### Skill packs

`team.json` lists skills as either bare role codes or pack names, expanded at
load time by `expandSkills()`:

| Pack | Expands to |
| --- | --- |
| `KITCHEN_ALL` | Head Chef → Kitchen Lead → Chef → Commis → Kitchen Porter |
| `KITCHEN_CHEF` | Chef → Commis → Kitchen Porter |
| `KITCHEN_PORTER_ONLY` | Kitchen Porter |
| `FOH_ALL` | Host · Waiter · Food Runner · Glass Collector |
| `BAR_ALL` | Bartender · Barista · Barback |
| `MANAGEMENT_ALL` | GM · Duty Manager · Floor Manager · Bar Manager |
| `SHIFT_MANAGEMENT` | Duty Manager · Floor Manager · Bar Manager |

Packs are a convenience for the common case. Anyone whose sign-off does not
follow a pack lists their roles individually — Lakpa and Maria both do.

### The team as configured

See [`CAPABILITY_MATRIX.md`](./CAPABILITY_MATRIX.md) for the generated grid.
The shape of it:

- **Joey** and **Dominic** are the two most senior people. Both cover every
  management, bar and floor role. One of them is normally the person in charge.
- **Ella** and **Carla** are duty managers. Ella runs opens and closes and the
  bar; Carla covers the whole of front of house as well.
- **Eli** and **Nef** have the same sign-off as each other: duty manager, bar
  manager, host, food running and waiting on.
- **John** is a bar and floor all-rounder, weekends only, capped at 20 hours.
- **Lakpa** is signed off for exactly three jobs: food running, host, waitress.
- **Maria** is signed off for exactly two: food running and glass collecting.
- **Oli** and **Rahul** run the kitchen and cover it top to bottom.
- **Samir**, **Zain** and **Christopher** are chefs, dropping to commis or pot
  wash when needed.
- **Hasan** is pot wash only.
- **Ali** holds the SIA badge and works the door.

---

## 2. Rules

### Hard rules — the engine will leave a shift empty rather than break one

| Code | Rule |
| --- | --- |
| `NO_SKILL` | Not signed off for the role |
| `MISSING_CERTIFICATION` | Role needs a certification they do not hold |
| `TIME_OFF` | Dated absence |
| `OUTSIDE_ALLOWED_DAYS` | Outside their `onlyDays` (e.g. weekends only) |
| `DAY_UNAVAILABLE` | On their `unavailableDays` (e.g. no Tuesdays) |
| `EARLIEST_START` / `LATEST_END` | Outside the hours they can work |
| `NOT_KEY_HOLDER` | Shift lead must be able to open or lock up |
| `DOUBLE_SHIFT` | Already on that day, or the times overlap |
| `INSUFFICIENT_REST` | Under 11 hours between shifts |
| `MAX_DAYS_PER_WEEK` / `MAX_CONSECUTIVE_DAYS` | Contract day limits |
| `CONTRACT_MAX_HOURS` | Over their personal weekly cap |
| `LEGAL_MAX_HOURS` | Over 48 hours |

Rest is measured on an absolute week timeline, so a shift finishing at 00:00
Saturday and one starting 09:00 Saturday is correctly scored as 9 hours of
rest, not 24.

### Soft preferences — the score, lower is better

| Weight | Effect |
| --- | --- |
| `utilisation` | Pulls each person towards their contracted hours |
| `flexibility` | Holds all-rounders back so they are still free for the hard slots later in the pass |
| `gradeWaste` | Discourages putting a head chef on the pot wash |
| `primaryRoleBonus` | Prefers each person's default job |
| `bandPreference` | Prefers the shifts they like |
| `seniorityOnCritical` | Puts senior people on critical cover |
| `tightRest` | Penalises a legal but uncomfortable turnaround (under 13h) |
| `shiftCount`, `weekendLoad` | Spreads the week, and the weekends, around |

Weights live in `DEFAULT_WEIGHTS` and can be overridden per run — the natural
place for a "fair shares" vs "cheapest" toggle in a UI.

---

## 3. The routing algorithm

```
expandSlots(week, templates)      one Slot per unit of headcount
  ↓
order required slots              critical first, then scarcest role first
  ↓
for each slot:  routeSlot()       hard gate → score → best candidate
  ↓
repairGaps()                      one-level swap to clear what is left
  ↓
top up optional cover             only for people still under target hours
  ↓
validateRota()                    independent audit of the finished week
```

**Scarcity ordering** is what makes the greedy pass work. The engine counts how
many people are signed off for each role and fills the scarcest first, so the
single SIA badge and the two kitchen leads are placed before the all-rounders
have been spent on jobs anyone could have done.

**The repair pass** takes each unfilled slot, finds someone who has the skill
but is already committed that day, and checks whether their existing shift can
be handed to somebody else. One level of swapping clears most gaps without
producing a rota a manager cannot follow.

**Every rejection is recorded.** A gap is never just "unfilled" — it carries
the reason each person was ruled out, which is what turns "no waitress
available Friday lunch" into "everyone who can wait on is already at their
five-day limit".

**The router is the single entry point.** `routeSlot()` in
`engine/eligibility.ts` takes one slot and the state of the week and returns
ranked candidates plus a reason for everyone excluded. Weekly generation,
gap repair, absence backfill and the `npm run router` console are all callers
of it — there is one implementation of the rules, so no two features can
disagree about who may work what.

**Backfill reuses the same router.** `findCover()` in `engine/backfill.ts`
rebuilds the week, removes the absent person's shifts, and re-routes just those
slots against the rota that is still standing — so the options it returns are
already legal given everyone else's hours, rest and day counts. It returns both
a per-shift menu and a mutually consistent ring-round order, because picks
interact: two shifts a part-timer could each take alone may breach their cap
together.

**Validation is independent of scheduling.** `validateRota()` re-derives every
hard rule from the finished assignments rather than trusting the scheduler, so
a bug in the router surfaces as a breach instead of a silently illegal rota.

---

## 4. Data contracts

Anything built on top binds to these. They are the stable surface.

### Input: `rota/data/team.json`

```jsonc
{
  "staff": [{
    "id": "lakpa",
    "name": "Lakpa",
    "homeDepartment": "FLOOR",
    "seniority": 35,
    "primaryRole": "WAITER",
    "skills": ["FOOD_RUNNER", "HOST", "WAITER"],   // role codes or pack names
    "certifications": ["ALLERGEN_TRAINED"],
    "contract": {
      "type": "FULL_TIME",
      "targetHours": 38, "maxHours": 45,
      "maxDaysPerWeek": 5, "maxConsecutiveDays": 5
    },
    "availability": {
      "unavailableDays": [], "onlyDays": null,
      "earliestStart": null, "latestEnd": null, "timeOff": []
    },
    "preferredBands": ["MORNING", "MID", "EVENING"],
    "hourlyRate": null                              // null → the role default
  }]
}
```

### Input: `rota/data/shifts.json`

```jsonc
{
  "templates": [{
    "id": "FOH_EVENING_PEAK",
    "label": "Front of House Evening",
    "band": "EVENING",
    "department": "FLOOR",
    "start": "16:00", "end": "00:00",              // end ≤ start rolls past midnight
    "days": ["FRI", "SAT"],
    "requiresKeyHolder": true,
    "demand": [
      { "role": "DUTY_MANAGER", "min": 1, "max": 1, "priority": "CRITICAL" },
      { "role": "BARTENDER",    "min": 1, "max": 2, "priority": "CRITICAL" }
    ]
  }]
}
```

Cover levels are pure data. Changing how busy a Friday is means editing `min`
and `max` — never the code.

### Output: `Rota`

```ts
{
  weekStart, weekEnd, generatedAt,
  assignments: [{ staffId, staffName, role, roleLabel, date, day,
                  start, end, grossHours, paidHours, hourlyRate, cost,
                  rationale }],
  gaps:        [{ slot, rejections: [{ staffName, code, detail }] }],
  violations:  [{ severity: 'BREACH' | 'WARNING', code, staffName?, detail }],
  summary: { byStaff: [...], totalPaidHours, totalCost,
             requiredSlots, filledRequiredSlots, fillRate }
}
```

`rota-<week>.json` is exactly this object. A UI needs nothing else.

---

## 5. What to build on top

The engine is done. What is missing is everything a manager touches:

1. **Team editor** — the capability matrix as a clickable grid. Ticking a box
   writes a role code into `skills`. This is the highest-value screen: sign-off
   is what actually constrains the rota.
2. **Availability and holiday** — writes `unavailableDays`, `onlyDays` and
   `timeOff`. Ideally staff-facing, so requests come in rather than being typed
   up second-hand.
3. **Demand editor** — the `min`/`max` numbers per shift, per day.
4. **Rota board** — the generated week, drag to reassign. Every drop must run
   `checkEligibility()` and refuse with the returned reason, so the UI cannot
   create a rota the engine would reject.
5. **Publish** — the HTML board in `out/` is the staff-facing artefact.

Persistence is the one real decision left. The engine reads JSON; swapping that
for Postgres, Supabase or a Google Sheet means replacing `load.ts` only —
nothing downstream knows where the data came from.

---

## 6. Placeholders — confirm before anyone is paid from this

| What | Where | Status |
| --- | --- | --- |
| Hourly rates | `defaultHourlyRate` in `roles.ts` | Indicative. Replace with the payroll export. |
| Christopher — no Tuesdays | `team.json` | Placeholder from the brief's example rule. |
| John — weekends only, 20h | `team.json` | Placeholder from the brief's example rule. |
| Everyone else's availability | `team.json` | Assumed fully available. Nobody has confirmed. |
| Contract targets and caps | `team.json` | Assumed from role and contract type. |
| Trading hours and cover levels | `shifts.json` | A plausible pub week, not the real one. |
| Certifications | `team.json` | Assumed from role. Only Ali's SIA badge actually gates anything today. |

Names follow the brief: Enertila appears as **Ella**, and the `AI` suffixes on
the old sheet have been dropped.

---

## 7. Running it

```bash
npm run router -- --role SECURITY --free        # ask the router directly
npm run rota -- --week 2026-08-24 --out out    # generate a week
npm run cover -- --absent samir --date 2026-08-27   # backfill an absence
npm run matrix                                  # regenerate the capability matrix
npm run check                                   # typecheck + tests
```

Outputs `rota-<week>.md`, `.csv`, `.json` and `.html`. The CLI exits non-zero
when a required shift is uncovered, so CI can gate a publish on full cover.

No runtime dependencies. TypeScript is a dev dependency for typechecking only;
Node 22.18+ runs the `.ts` files directly.
