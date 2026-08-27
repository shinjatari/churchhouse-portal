# Prompt B — make it SIMPLE

Send this **after** Prompt A is reported done. It finishes the shape and removes
everything that only looks finished.

Paste everything below the line into Bolt as one message.

---

Now make the app honest and complete in shape. Two jobs: **hide what does not
work**, and **finish the four screens that matter**. Nothing else.

## Rule for this whole task: no dead controls

Every button must do something, and every screen must either work or not be
reachable. From your own audit, these are currently dead:

- **People**, **Requests**, **Reports** — "This view is coming soon." Remove them
  from the sidebar entirely, except People which you are building below.
- **Bookings band** — `onAddBooking` is a noop and there are zero bookings.
  Hide the whole band behind a setting that is **off**. Keep the code; do not
  delete it. It comes back when bookings are real.
- **Notification bell** — nothing anywhere creates a notification, so it is
  permanently empty. Hide it behind the same kind of setting, off by default.

A screen that looks finished and saves nothing costs more trust than a missing
screen.

## Build these four

**1. People** (admin and manager)
- List every employee: name, department, contract type, weekly target, active.
- Open one to edit: contact details, contract type, target and max hours, max days,
  hourly rate, certifications, active/inactive.
- Two counts on each row: how many roles they are signed off for, and whether any
  availability is recorded.
- Add a new employee. Deactivate one (never delete — their shift history must stay).

**2. Availability** (the missing data from Prompt A §4)
- A staff member sets when they are or are not available. Managers can set it for
  anyone.
- Two kinds: **one-off** (a date or date range) and **repeating** (a weekday, e.g.
  never Tuesdays), plus optional earliest start and latest end.
- Write it to the fields `checkEligibility` already reads, so the four dormant
  rules start firing the moment real data exists.
- Show it on the rota grid as a coloured dot.

**3. Leave**
- The `leave_request` table already exists. Build the flow on it.
- Staff: request leave (dates, type, note), see their own, see the decision.
- Manager: see everyone's, approve or decline with a reason, add leave for someone.
- Approved leave blocks a shift on those dates — `checkEligibility` already has
  `TIME_OFF`; make sure the trigger from Prompt A honours it too.
- Approved leave shows on the rota grid as a block.

**4. My shifts** — a plain list inside My Week
- My shifts, newest first: day, date, times, role, paid hours.
- The week's total paid hours against my contracted target.
- Nothing about anyone else, and no pay but my own.

## Then one thing that makes it usable on paper

A print view of the published week: the grid, one page, black on white, venue name
and week dates at the top. Managers still pin rotas to a wall.

## Deliberately still not building

Do not add these, even if they seem quick:
- Drag and drop
- A reports page
- Creating bookings
- Sending notifications of any kind
- Clocking in and out
- Multiple venues
- MAX_CONSECUTIVE_DAYS

## When you are done

- [ ] Every item in the sidebar leads to a screen that works
- [ ] No button anywhere does nothing when clicked
- [ ] A manager can add an employee, set their availability, and see the dashboard
      "rules not active" warning shrink as real data goes in
- [ ] Setting someone unavailable on a Tuesday then trying to roster them on a
      Tuesday is refused, with the reason
- [ ] Approving leave then trying to roster that person on those dates is refused
- [ ] A staff login sees their own shifts and hours, and nobody else's
- [ ] The published week prints on one page and is readable in black and white

Report each as done / not done / partly, with the reason. Do not call it finished
if any fail.
