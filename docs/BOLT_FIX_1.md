# Bolt fix 1 — the save error, and setup mode

Paste everything below into Bolt as one message.

---

Two things: one bug that must be fixed, and one temporary change so we can get
the rota populated while we confirm the real sign-offs.

## 1. Bug — shifts will not save

Saving a shift fails with:

```
new row for relation "shift" violates check constraint "shift_status_check"
```

The app is writing a `status` value that the table's CHECK constraint does not
allow. Find the constraint, find every value the code actually writes, and make
them agree. Do not fix this by removing the constraint — keep it and widen it to
the full set of states this app needs:

`draft`, `open`, `offered`, `claimed`, `pending_approval`, `scheduled`,
`published`, `in_progress`, `completed`, `cancelled`, `no_show`

Define them in **one** place — a Postgres enum type or a `shift_status` lookup
table — and have the TypeScript type derive from it, so a status the database
rejects cannot be written by the app in the first place. Then re-test: create,
auto-generate, drag-and-drop, claim, publish and cancel a shift, and confirm each
one saves.

While you are in there, check the other tables for the same mismatch —
`booking.status`, leave requests, and claims are all likely to have it.

## 2. Setup mode — unblock everyone, temporarily

Right now the rules are correctly refusing things, e.g. Ali as Bar Manager:

> Ali is not signed off as Bar Manager
> Ali is missing PERSONAL_LICENCE certification required for Bar Manager
> Ali cannot work past 00:00

That is the system working, but it is stopping us populating the rota before we
have confirmed the real sign-off list. So:

**Sign every staff member off for all 17 roles**, and **remove all
per-person time and day restrictions** — no earliest start, no latest end, no
day exclusions. Drop the provisional rules entirely for now: Christopher's
no-Tuesdays, John's weekends-only, and Ali's 16:00–00:00 window all go.

> Set availability to **unrestricted**, not to 11:00–00:00. Our earliest shift
> template starts at **09:00** (Kitchen Day and FOH Morning on Fri/Sat/Sun), so an
> 11:00 earliest-start would leave every morning shift unfillable and we would be
> straight back to the same problem from the other direction.

**Certifications are different — do not fake them.** Do not write
`PERSONAL_LICENCE` onto Ali's record, or `SIA` onto anyone who does not hold the
badge. A Personal Licence and an SIA badge are legal documents; a database saying
someone holds one when they do not is a false record, and it is the record we
would be showing a licensing officer. Instead add a single Settings switch:

- `enforce_certifications` — default **off** during setup.
- When off, a missing certification is an **amber warning on the shift**
  ("Ali — no Personal Licence on file"), not a block.
- When on, it is a hard block exactly as it is today.
- Turning it on must immediately list every existing shift that would now fail,
  so we can see what we are committing to before we flip it.

## 3. What must stay switched on, even in setup mode

Sign-offs are ours to give. Time is not — it is arithmetic, and it is the part
that keeps the rota honest. Keep every one of these blocking, always:

- No double shifts and no overlapping times
- Minimum 11 hours' rest between shifts
- Maximum 48 hours a week, and each person's own contract cap
- Max days per week and max consecutive days
- Key holder required on opening and closing shifts

If those go too, the app is a spreadsheet with colours.

## 4. Make it obvious this is temporary

- A persistent amber banner across the top: **"Setup mode — everyone is signed
  off for every role. Certification checks are off. Confirm the real sign-offs
  before publishing a live rota."**
- Publishing while setup mode is on adds the same warning to the published view
  and the print view.
- A **Sign-offs** screen: staff down the side, the 17 roles across the top, tick
  boxes in the grid, one **Save**. Turning setup mode off later must be a matter
  of untick­ing boxes on that screen — never a code change or a database script.
- Show a count on the dashboard: *"16 of 16 staff signed off for all 17 roles —
  not yet confirmed."*

## 5. One more thing to check while you are here

That Ali shift showed **5.5h, £88.00** — which is 5.5 × £16.00, Ali's own
Security rate, not the £16.50 Bar Manager rate for the job being worked. Decide
the policy and state it in Settings, because it affects wages:

- pay the **person's own rate** always, or
- pay the **higher of** the person's rate and the role's rate when they are
  rostered into a higher-graded role.

The second is the usual arrangement and the fairer one. Either way, show which
rule produced the number, on the shift.

## 6. Acceptance criteria

- [ ] Creating, generating, dragging, claiming, publishing and cancelling a shift all save without a constraint error
- [ ] There is exactly one definition of the shift status list, and the app's type comes from it
- [ ] Ali can be rostered as Bar Manager, with an amber "no Personal Licence on file" warning — and **no** Personal Licence has been written to his record
- [ ] Christopher can be given a Tuesday, John a Monday, Ali a 09:00 start
- [ ] Turning `enforce_certifications` back on immediately lists every shift that would fail
- [ ] A 00:00 finish followed by a 09:00 start is **still refused** for 11h rest
- [ ] Nobody can still be pushed past 48h or their own contract cap
- [ ] The setup-mode banner shows on screen, on the published rota and on the print view
- [ ] The Sign-offs grid saves, and unticking a box immediately makes that person ineligible for that role
