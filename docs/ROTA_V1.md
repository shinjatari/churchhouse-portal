# Rota v1 — the simple version

The scope is deliberately small. Six screens, five tables, three rules. Everything
clever comes later, and the schema below leaves room for it.

Paste the section below the line into Bolt as one message.

---

Build the simplest rota that actually works, and nothing more. If something is
not on this page, do not build it — I will ask for it later. I would rather have
six screens that all work than fifteen that half work.

This is for **Church House Banbury**. One venue. Use our own look and our own
name throughout — do not copy another product's branding or artwork.

## The six screens

**1. Dashboard** — the first screen after logging in.
- The shift I am on right now, if any, with a **Clock in** / **Clock out** button.
- My next shift: day, date, times, role.
- At a glance: my next booked leave · how many open shifts there are · requests
  waiting on me (managers only) · who is on leave today.
- Nothing else.

**2. Rota** — the week grid.
- Employees down the side, the seven days across the top. Scrolls both ways.
- A row at the top for **Open shifts** — shifts with nobody assigned.
- Each shift card shows times, role, and its note if it has one.
- Tap an empty cell to add a shift; tap a shift to edit or delete it.
- Under each day, a one-line summary: *"6 working · 1 on leave"*.
- Leave shows on the grid as a block; marked unavailability shows as a coloured dot.
- Week picker, and a **Publish** button. Publishing marks the week published and
  makes it visible to staff. Before that it is a draft only managers can see.

**3. Shifts** — my shifts as a plain list, newest first, no one else's clutter.
- Managers get a filter to look at one employee at a time.
- Each row: day, date, times, role, paid hours.

**4. Leave**
- Staff: request leave (dates, type, optional note), see their own requests and
  their allowance — used, remaining, total.
- Managers: see everyone's, approve or decline, add leave on someone's behalf.
- Approved leave appears on the rota grid.

**5. Timesheets**
- One row per worked shift: scheduled start/end, actual clocked start/end, break
  minutes, paid hours.
- Flag a row **Late** if clocked in more than 5 minutes after the scheduled start,
  and **Overtime** if clocked out more than 15 minutes after the scheduled end.
- Totals at the bottom: scheduled hours, paid hours.
- A manager can correct a time, and the row is then marked **Edited**.

**6. Availability**
- A staff member marks when they are or are not available.
- Two kinds: **one-off** (a date or date range) and **repeating** (e.g. never
  Tuesdays, or only weekends).
- Managers can mark it on someone's behalf.
- It shows on the rota as a coloured dot. In v1 it is **information only** — it
  warns, it does not block.

## The data

Five tables. Keep them this simple.

**employee** — id, full_name, email, phone, role (their usual job title, plain
text for now), employment_type, contracted_hours_per_week, hourly_rate,
leave_allowance_days, is_active, permission_level (`admin` / `manager` / `staff`)

**shift** — id, employee_id (**nullable — null means an open shift**), date,
start_time, end_time, break_minutes, role, note, status, published_at
- status is one of: `draft`, `published`, `cancelled`. Define that list in **one**
  place and have the app's type come from it, so the app can never write a value
  the database rejects.
- If end_time is less than or equal to start_time the shift runs past midnight and
  ends the next day. Handle that everywhere hours are counted.

**leave** — id, employee_id, start_date, end_date, leave_type, status
(`pending` / `approved` / `declined`), note, decided_by, decided_at

**availability** — id, employee_id, kind (`one_off` / `repeating`), is_available,
date_from, date_to, weekday, note

**time_entry** — id, shift_id, employee_id, clocked_in_at, clocked_out_at,
break_minutes, was_edited, edited_by, edited_at

## The only three rules in v1

1. **No overlap.** One person cannot be on two shifts whose times overlap. Refuse
   the save and say so.
2. **Paid hours = shift length minus break.** A 09:00–17:00 with a 30-minute break
   is 7.5 hours. Cost = paid hours × that person's hourly rate.
3. **Staff see their own.** A `staff` login sees their own shifts, their own leave,
   their own timesheet, plus the published rota and the open shifts. They cannot
   see anyone's pay but their own, and cannot edit anyone's record but their own
   requests. Enforce this in the database with row-level security, not by hiding
   buttons.

That is all. No skills matrix, no certifications, no rest rules, no hour caps in
v1.

## Do not build these yet

I know these are missing. Leave them out on purpose:

- Who is signed off for which role, and blocking on it
- Certifications (Personal Licence, SIA) and blocking on them
- Minimum rest between shifts, maximum days, weekly hour caps
- Auto-generating a week from templates
- Staff claiming open shifts themselves
- Push notifications, SMS, email
- Bookings and covers on the rota
- A clocking-in tablet or kiosk, PINs, photos
- Multiple venues
- Reports beyond the totals named above

Do not add them "while you're in there". When v1 works end to end, I will ask.

## Acceptance criteria

- [ ] A manager can log in, add a shift, and see it on the grid after a refresh
- [ ] A shift saved with no employee shows in the **Open shifts** row
- [ ] Two overlapping shifts for the same person are refused, with a clear reason
- [ ] 09:00–17:00 with a 30-minute break reads as 7.5 paid hours; a 20:00–02:00
      shift reads as 6 hours, not minus 18
- [ ] Publishing a week makes it visible to a `staff` login; before that it is not
- [ ] A `staff` login cannot read another employee's pay or edit their shifts —
      verified against the database, not just the UI
- [ ] Clock in and clock out write a time entry, and it appears on the timesheet
      with scheduled and actual side by side
- [ ] A clock-in 12 minutes late flags the row **Late**
- [ ] A leave request can be raised, approved, and then shows on the rota grid
- [ ] Marked unavailability shows as a dot on the grid and blocks nothing
- [ ] Every screen survives a hard refresh, and nothing on any screen is mock data

When it is done, tell me which acceptance criteria pass and which do not. Do not
tell me it is finished if any of them fail.
