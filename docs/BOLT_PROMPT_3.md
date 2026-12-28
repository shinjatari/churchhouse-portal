# Bolt prompt 3 — clocking in and out, and the discipline layer

Paste everything below into Bolt as one message. It assumes prompts 1 and 2 have
been applied: the real 16 staff, the 17 roles, `checkEligibility()`, staff logins,
bookings on the grid, and claimable open shifts.

This is the layer the whole system rests on. A rota is a plan; without recorded
in and out times it stays a plan. Everything here exists to turn the plan into a
fact, and to make the difference between the two visible the same day it happens.

---

## 1. Clocking in and out

**Primary method: a fixed tablet at the venue, PIN + photo.**

- The tablet runs a locked kiosk screen showing today's shifts.
- A person taps their name, enters a 4-digit PIN, and the device takes a photo at
  that moment. The photo is stored against the punch.
- Big, unambiguous buttons: **Clock in**, **Start break**, **End break**,
  **Clock out**. Never let someone guess which state they are in — the screen must
  say *"Ella — clocked in at 08:57, on shift 3h 12m"*.
- The kiosk works if the wifi drops: queue punches locally and sync when it
  returns. A punch is never lost and never silently discarded.

**Secondary method: their own phone, with a geofence.** Only allowed inside a
configurable radius of the venue (default 150m). If they are outside it, the app
refuses and says so, and offers "request a manual punch" instead.

Why the photo: a PIN on its own can be given to a colleague. The photo makes
clocking in for someone else a thing a person has to actively fake, and it takes
about two seconds. Do not build face recognition — a photo a manager can glance at
is enough, and it avoids biometric data entirely.

**Manual punches.** A manager can add or correct a punch, but it must always
record who changed it, when, the old value, the new value, and a required reason.
Corrected punches show a small pencil marker on the timesheet forever. No silent
edits, ever.

## 2. Rostered vs actual — this is the whole point

Every shift carries both: what was planned and what happened. Show them side by
side everywhere, never one without the other.

| exception | definition (all thresholds editable in Settings) |
|---|---|
| `LATE_IN` | clocked in more than the grace period after rostered start (default 5 min) |
| `NO_SHOW` | rostered, never clocked in, shift start passed by 30 min |
| `EARLY_OUT` | clocked out more than 10 min before rostered end |
| `LATE_OUT` | still clocked in more than 15 min after rostered end |
| `LONG_BREAK` | break exceeded its allowance |
| `NO_BREAK` | worked over 6h with no break recorded |
| `UNROSTERED` | clocked in on a shift they were not rostered for |
| `MISSING_PUNCH` | clocked in, never clocked out |

Each exception gets a status: **open → acknowledged → resolved**, with an optional
reason a manager records (*"bus cancelled, agreed"*, *"asked to stay for the party"*).
An exception nobody ever actions is worse than no system at all, so keep an open
count badged on the manager dashboard until it is dealt with.

## 3. Rounding and grace — get this right, it is a legal matter

Make the policy explicit and configurable, and never let it round only in the
venue's favour:

- Grace period on lateness (default 5 min) affects **whether it is flagged as an
  exception**. It must not affect pay — worked time is paid time.
- Rounding, if used at all, rounds to the nearest 5 minutes, in **both**
  directions. Default it to **off** and pay to the actual minute.
- A person who clocks in early is not paid from the early punch. Paid time starts
  at the rostered start unless a manager approves the early start.
- Break deduction: use **recorded breaks** when they exist. Only fall back to the
  policy deduction (30 min once past 6h, 60 min once past 9h) when no break was
  clocked — and flag it as `NO_BREAK` when that happens.

Put a line in Settings stating the policy in plain English, and show it to staff
on their own timesheet, so nobody is surprised by their hours.

## 4. Alerts — before, during and after the shift

One notification service, the one built in prompt 2. Quiet hours apply except for
the "you are late" alerts.

**To the staff member:**

| when | message |
|---|---|
| the evening before | *"You're on tomorrow, 09:00–17:00, Barista. 96 covers booked from 18:00."* |
| 2h before | *"Your shift starts at 09:00."* |
| rostered start + 5 min, not clocked in | *"You're not clocked in — your shift started at 09:00."* |
| break running long | *"Your break is over 30 minutes."* |
| 15 min after rostered end, still clocked in | *"You're still clocked in — don't forget to clock out."* |
| weekly | *"Last week: 4 shifts, 31h 45m, 1 late. Your timesheet is approved."* |

**To the duty manager, live:**

| when | message |
|---|---|
| 10 min after a rostered start with no punch | *"Lakpa hasn't clocked in — 10 min late, FOH Morning."* |
| a no-show at +30 min | *"NO SHOW: Lakpa, Waiter 09:00–17:00. 3 people can cover — offer it?"* — and the button offers the shift straight into the claim flow from prompt 2 |
| someone clocks in unrostered | *"Zain clocked in but isn't on the rota today."* |
| anyone still on 30 min past shift end | *"3 people still clocked in past their end time — £41 of unplanned wage so far."* |

That last one matters as much as lateness. Unplanned overtime is money leaving the
business quietly, and nobody notices until payroll.

**Live floor view.** One screen the duty manager keeps open: who is on site right
now, who is on break, who is late, who is due in within the next hour, and the
running wage cost of the day against its bookings. This is the screen that makes
the system feel alive.

## 5. Timesheets and approval

A weekly timesheet per person: each shift showing rostered times, actual times,
breaks, paid hours, variance, and any exceptions with their reasons.

- Staff see their own and can flag a disagreement before approval.
- A manager reviews the exceptions and approves the week.
- **Once approved, the week locks.** Reopening requires a manager, a reason, and it
  is recorded.
- Export approved weeks as CSV for payroll: name, paid hours, rate, gross,
  exception count.
- Keep an immutable audit log of every punch and every edit. UK employers must keep
  working-time and minimum-wage records — build the export now, not later.

## 6. The record that supports a conversation

Per person, over a rolling 12 weeks: shifts worked, hours, lateness count, average
minutes late, no-shows, unapproved early leaves, and shifts claimed (picking up
cover is a positive and should be counted as one).

Show it as **facts with dates, not a score**. The app must never issue a warning,
never rank people against each other, and never take an action off the back of it.
It exists so a manager walks into a one-to-one with the actual record rather than
an impression, and so a person who is reliably early gets that recognised too.

Link each role to a **job description** document — duties, opening and closing
checklists, standards — stored per role, versioned, and acknowledged by the staff
member with a timestamp. New starter sees it on their first login. When a duty
changes, everyone signed off for that role is asked to re-acknowledge.

## 7. Opening and closing checklists

Attach a checklist to a shift template. The person on that shift completes it on
their phone or the tablet: tick items, add a note, photograph anything that needs
it (fridge temperatures, cellar, the till reading).

- The closing checklist must be completed before clock-out is allowed on a shift
  marked `requires_closing_checklist`.
- Incomplete checklists appear on the manager's morning view.
- Store them with the shift so a week can be audited later.

This is where "discipline" becomes something other than watching the clock — the
timing proves they were there, the checklist proves the job was done.

## 8. What the actuals feed back into

Once real times exist, the rota stops guessing. Build these read-only reports and
let the auto-generator use them:

1. **Where the plan is wrong** — roles that consistently overrun their rostered end
   (if FOH Evening runs 40 minutes past close every Saturday, the template is wrong,
   not the staff).
2. **Real covers per head** — from bookings plus actual headcount, replacing the
   fixed ratio in Settings with a measured one.
3. **Cost of variance** — planned wage cost vs actual wage cost per week, per
   department, and where the gap comes from.
4. **Forecast** — same weekday, same season, last 8 weeks of covers, to suggest the
   headcount for the week being built.

Each of these must show the data it is based on. A suggestion a manager cannot
interrogate will be ignored, and should be.

## 9. Privacy — tell the staff, in the app

Photos at clock-in and phone location are personal data. Build this in, do not
bolt it on:

- A short, plain-English privacy notice on the staff app: what is collected, why,
  who sees it, how long it is kept.
- Retention: clock-in photos auto-delete after a configurable period (default 90
  days). Location is stored as a yes/no "inside the venue radius", **never as
  coordinates** and never outside a shift window.
- Location is only ever read at the moment of a punch. No background tracking of
  any kind — do not request it, do not build it.
- A staff member can see their own punch history and photos at any time.

## 10. Acceptance criteria — I will check these

- [ ] A person can clock in on the tablet with a PIN, and the punch stores a photo and the exact time
- [ ] Pulling the wifi mid-shift does not lose a punch — it syncs when the connection returns
- [ ] Clocking in 12 minutes late raises `LATE_IN` and notifies the duty manager
- [ ] Not clocking in at all raises `NO_SHOW` at +30 min, and the manager's alert offers the shift into the claim flow in one tap
- [ ] Someone still clocked in 30 minutes past their end time triggers an alert with the running unplanned cost
- [ ] Paid hours use the recorded break; with no break recorded on a 9h shift, the policy deduction applies and `NO_BREAK` is flagged
- [ ] A manager edit to a punch records who, when, before, after and why — and cannot be made silently
- [ ] An approved timesheet locks, and reopening it is recorded
- [ ] CSV payroll export matches the approved hours exactly
- [ ] A closing checklist blocks clock-out until it is complete
- [ ] The staff app shows the privacy notice, and clock-in photos older than the retention period are gone
- [ ] The live floor view shows who is on site, right now, and updates without a refresh

## 11. Do not

- Do not build face recognition or any biometric matching.
- Do not track location outside the moment of a punch.
- Do not let the app issue warnings or discipline anyone automatically. It records;
  a manager decides.
- Do not round worked time in the venue's favour only.
- Do not let a punch be edited without a reason and an audit entry.
