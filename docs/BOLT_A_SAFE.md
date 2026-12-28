# Prompt A — make it SAFE

Send this one first. It builds no new features. It closes the holes the audit
found, in order of how much damage each could do.

Paste everything below the line into Bolt as one message.

---

Your audit was good and honest — thank you. It found real problems. Fix them in
this order. Add **no new features** while doing this. If you finish early, stop.

## 1. Anyone who signs up becomes a manager

Your audit: *"signUp in LoginScreen defaults to manager. Any anonymous user can
sign up and become a manager with full schedule access. No invitation flow."*

This is the most serious thing in the report. Anyone who finds the URL can see
the whole rota, everyone's hours, and everyone's pay.

Fix it:
- New accounts get `account_type = 'employee'` and **no** `employee_id` link. That
  combination can see nothing but an empty "My Week" and a message saying an
  administrator needs to activate their account.
- Only an `admin` can raise someone to `manager` or `admin`.
- Delete `AccountSetupScreen`'s ability to pick your own account type. Nobody
  chooses their own permission level.
- Add a real invite: an admin enters a name and email, the app creates the invite,
  and signing up against that email links straight to that employee record with
  the account type the admin chose. Sign-ups with no matching invite land in the
  locked state above.

## 2. The rules are decoration — enforce them in the database

Your audit: *"There is no server-side validation — all checks are client-side
only."* And RLS grants INSERT/UPDATE on `shift` to any authenticated user in the
organisation.

Together that means every rule in `checkEligibility` can be walked straight past
by anyone with a login and the API URL. The drawer disables a button; the database
accepts anything.

Fix it:
- Write a `BEFORE INSERT OR UPDATE ON shift` trigger function in Postgres that
  re-checks the **hard** rules and raises an exception if any fails: not signed off
  for the role, missing certification (when `enforce_certifications` is on),
  approved leave, outside allowed days/hours, overlapping shift, under 11 hours'
  rest, over max days per week, over contract hours, over 48 hours.
- The exception message must be the same plain English the drawer shows.
- A trigger cannot be bypassed by any client, so this is the real gate.

**This deliberately means the rules exist twice** — once in `validation.ts` for
instant feedback while typing, once in SQL for enforcement. That is correct and
intended. To stop them drifting apart, add a test that builds a set of cases,
runs each through both, and fails if the two ever disagree.

## 3. Claiming a shift skips every rule

Your audit: *"handleClaim in App.tsx does NOT run checkEligibility before writing
the claim."*

Once §2 is done the trigger catches this — but fix the path properly too: run
`checkEligibility` at the moment of the claim, and show the reason if it fails.
Re-check at claim time, not offer time; the week has moved since it was offered.

## 4. Four rules can never fire, and nothing says so

Your audit: *"employee.availability_json is currently empty {} for all employees…
OUTSIDE_ALLOWED_DAYS, DAY_UNAVAILABLE, EARLIEST_START, LATEST_END will never
fire for real staff."* And `employee_role` has 272 rows — every person signed off
for every role, so `NO_SKILL` never fires either.

So the validation engine reports as comprehensive and currently blocks almost
nothing for the real team. That is worse than having no rules, because it looks
safe.

Fix it — do not silently fill in data:
- On the dashboard, a permanent amber panel: **"Rules not active: 5 of 13 checks
  cannot fire on your current data."** List them, and say why for each — *"no
  availability recorded for any staff"*, *"every employee is signed off for every
  role (setup mode)"*.
- The panel disappears by itself once the data exists. It is not dismissible.
- Add a per-employee count on the People screen: *"Signed off for 17 of 17 roles —
  not yet confirmed."*

## 5. A login cannot be connected to a person

Your audit: *"There is NO admin UI to set this — it would need manual DB editing."*

Until that link exists, "My Week" cannot show anyone their shifts. Build the
smallest possible screen: a list of user accounts, each with a dropdown of
employees, and Save. Admin only.

## 6. Demo credentials on the login screen

Your audit: *"LoginScreen.tsx lines 162-173: Hardcoded 'Demo login:
demo@shiftpilot.app / demo1234'."*

Delete the box. Then check whether that account actually exists in Auth, and if it
does, delete the account too. Tell me which it was.

## 7. Publishing does not re-check anything

Your audit: *"The handlePublish path does not re-validate all shifts. It only
checks if open shifts exist."*

A shift can be legal when saved and illegal by publish time — someone's leave gets
approved, a sign-off is removed. Re-run validation across every shift in the week
on publish. If any fail, block, and list them with names, times and reasons.

## 8. Fifty-four dead tables

Your audit: *"Legacy/unused tables still present (54 tables) … the entire v4_*
namespace (35+ tables)."*

Before deleting anything: list every one of them with its row count, and tell me
which hold data and which are empty. **Do not drop any table until I have seen
that list and replied.** Old staff and pay rows may be sitting in them, and if RLS
was never enabled on those tables they are readable by any logged-in user — check
that too and tell me.

## 9. Two smaller bugs from your own list

- `RotaGrid.tsx` line 130 — the header cost uses `default_hourly_rate` and ignores
  the pay-rate rule the drawer applies, so the cost shown is wrong. Use the same
  `calculateShiftRate` in both.
- `Sidebar.tsx` line 77 — the location dropdown changes nothing. With one venue
  it is invisible; wire it up or remove it.

## When you are done

Report against this list, item by item: **done / not done / partly, and why.**
Do not tell me it is finished if any item is not. Then run through these and tell
me the result of each:

- [ ] A brand-new sign-up cannot see the schedule, anyone's hours, or anyone's pay
- [ ] Inserting an illegal shift **directly through the API**, bypassing the UI, is
      refused by the database with a readable message
- [ ] Claiming a shift that would break the 11-hour rest rule is refused
- [ ] The dashboard shows which rules cannot currently fire, and why
- [ ] An admin can link a login to an employee, and that person then sees their
      own shifts in My Week
- [ ] No demo credentials appear anywhere
- [ ] Publishing a week with a shift that has become illegal is blocked, and names it
- [ ] The header cost figure matches the sum of the shifts underneath it
