# Bolt audit prompt — "what have you actually built?"

Paste everything below into Bolt as one message. Do it before giving Bolt any
more instructions. Then paste its whole answer back to me.

---

STOP. Do not write, change, generate, fix or delete any code, file, migration or
database row while answering this. This is an audit, not a task. If you notice
something broken while reading, write it in the report — do not fix it.

Read the actual codebase and the actual database and tell me exactly what exists
right now. Not what you intended to build, not what you were asked to build, not
what is planned — what is in the files and the tables at this moment. Where you
are unsure, write "UNKNOWN" rather than guessing. Where something is
half-finished, say so and say which half.

Answer in exactly these sections, in this order.

## 1. One-paragraph summary

What this app currently is, in plain English, as if to someone who has never seen
it.

## 2. Stack and structure

- Framework, language, styling, state management, build tool — with versions.
- Backend: what is it, is there a database, which one, is it actually connected
  and working, or still local/mock?
- Deployment: is anything actually deployed, and at what URL?
- Total file count and a tree of the source directory, two levels deep.

## 3. Every page and route

A table: route path → what the page does → **Working / Partly working / Stub or
placeholder**. Include every route, including any not linked from the navigation.

## 4. The database, exactly

For every table: its name, every column with its type, every constraint (CHECK,
UNIQUE, FOREIGN KEY, NOT NULL), and the current row count.

Then, separately:
- Paste the **exact** list of names currently in the staff/employee table.
- Paste the **exact** list of role names or codes currently stored.
- Say whether any demo, seed, placeholder or lorem data is still present
  anywhere, and name it.
- Is row-level security enabled on any table? On which, and with what policies?

## 5. Authentication

Is there any login? Who can log in? Are there roles or permission levels? Can a
staff member log in and see only their own shifts, or is the app currently
single-user with everything visible to everyone?

## 6. The scheduling rules

This is the most important section. For each rule below, say whether it is
**enforced (blocks the save) / warns only / not implemented**, and give the file
and function where it lives:

- Person is not signed off for the role
- Missing certification for the role (e.g. Personal Licence, SIA)
- Approved time off / holiday
- Outside the days that person can work
- Outside the hours that person can work
- Shift needs a key holder and nobody on it can key-hold
- Double shift / overlapping times on the same day
- Under 11 hours' rest between shifts — **and does it measure this across
  midnight correctly?** A shift ending 00:00 Saturday followed by one starting
  09:00 Saturday is 9 hours of rest, not 24. Say which answer your code gives.
- Over max days per week / max consecutive days
- Over that person's own contract hours cap
- Over 48 hours in the week

Then answer these:
- Is there **one** shared validation function that every write goes through, or
  are the rules duplicated per screen? Name the function and list every call site.
- Which write paths bypass it entirely, if any?

## 7. What the rota can actually do

For each, say Working / Partly / Not built:
- Create a shift manually
- Auto-generate a whole week from templates
- Drag and drop a shift onto someone
- Show an unfilled required shift as a gap, with a reason
- "Who can cover this?" list
- Leave / absence requests
- Publish, and block publishing when a required shift is unfilled
- Print or share the published rota
- Cost and hours reports

## 8. Bookings, clocking, notifications

For each of these three areas, say whether **anything at all** exists — tables,
UI, or code — and if so exactly what:
- Bookings (table, calendar view, covers, showing them on the rota grid)
- Clocking in and out (any punch record, kiosk, PIN, timesheets)
- Notifications (in-app, push, email, SMS)

If nothing exists for an area, say "nothing built" — do not describe what could
be built.

## 9. What is fake

List every place where the UI shows something that is not backed by real data:
hardcoded arrays in components, mock objects, `TODO`, buttons that do nothing,
numbers that are made up, screens that look finished but save nothing. Be
specific — file and line.

## 10. Known errors and broken things

Every error you know about right now, verbatim, with where it happens. Include
console errors, failing saves, and database constraint errors. I have already
seen this one and it must be in your list if it is still true:

`new row for relation "shift" violates check constraint "shift_status_check"`

## 11. What you were asked to do and did not do

I have given you instructions in previous messages. List every instruction you
did not complete, and say plainly why — you ran out of scope, it conflicted with
something, you did not understand it, or you did not get to it. Do not skip this
section and do not soften it. An accurate list here is worth more to me than the
work itself, because it is the only way I can tell you what to fix.

---

Rules for this answer:

- Facts from the code only. If you did not read the file, do not describe it.
- No plans, no proposals, no "next I could…". I did not ask for that.
- No claiming something works because it was in an instruction. Only because you
  read the code that does it.
- Do not shorten the answer to be polite. Length is fine. Vagueness is not.
- End with one line: **"Files read to produce this report: N"** and list them.
