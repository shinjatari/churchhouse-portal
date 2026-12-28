# Bolt prompt — make ShiftPilot real for Church House Banbury

Paste everything below into Bolt as one message.

---

Replace ALL demo/seed data in this app with the real Church House Banbury data below, and make the rota actually work. Right now the app is a shell with fake people in it — Ava Wilson, Chloe Taylor, Emma Watson, Freya Clark, George Young, Grace Robinson, Isla Anderson, James Cooper, Mia Johnson — and a fake venue called "The Anchor Bar". Delete every one of them. Delete any other placeholder/lorem seed rows anywhere in the codebase or database migrations. Nothing invented may remain.

## 1. Venue

One location: **Church House Banbury**. Remove "The Anchor Bar" and any other demo location. The location selector should show Church House Banbury only, and the app should default to it rather than "All locations".

## 2. Roles

Replace the current role list with exactly these 17 roles, in 5 departments. `grade` is department-relative and matters: within a department, a higher grade may be rostered DOWN into a lower-graded role, never up. Store `grade`, `department`, `is_manager`, `can_key_hold`, `requires_certifications` and `default_hourly_rate` as real columns — the scheduling rules read them.

| code | label | department | grade | manager | key holder | requires cert | rate £/h |
|---|---|---|---|---|---|---|---|
| GENERAL_MANAGER | General Manager | MANAGEMENT | 50 | yes | yes | PERSONAL_LICENCE | 22.00 |
| DUTY_MANAGER | Duty Manager | MANAGEMENT | 40 | yes | yes | PERSONAL_LICENCE | 18.00 |
| FLOOR_MANAGER | Floor Manager | MANAGEMENT | 30 | yes | yes | — | 16.50 |
| BAR_MANAGER | Bar Manager | MANAGEMENT | 30 | yes | yes | PERSONAL_LICENCE | 16.50 |
| BARTENDER | Bartender | BAR | 30 | no | no | — | 13.50 |
| BARISTA | Barista | BAR | 20 | no | no | — | 13.00 |
| BARBACK | Barback | BAR | 10 | no | no | — | 12.21 |
| HOST | Host | FLOOR | 30 | no | no | — | 13.00 |
| WAITER | Waiter / Waitress | FLOOR | 25 | no | no | — | 12.75 |
| FOOD_RUNNER | Food Runner | FLOOR | 20 | no | no | — | 12.21 |
| GLASS_COLLECTOR | Glass Collector | FLOOR | 10 | no | no | — | 12.21 |
| HEAD_CHEF | Head Chef | KITCHEN | 50 | yes | yes | FOOD_HYGIENE_L3 | 20.00 |
| KITCHEN_LEAD | Kitchen Lead | KITCHEN | 40 | no | yes | FOOD_HYGIENE_L2 | 17.00 |
| CHEF | Chef | KITCHEN | 30 | no | no | FOOD_HYGIENE_L2 | 15.00 |
| COMMIS_CHEF | Commis Chef | KITCHEN | 20 | no | no | FOOD_HYGIENE_L2 | 13.00 |
| KITCHEN_PORTER | Kitchen Porter / Potwash | KITCHEN | 10 | no | no | — | 12.21 |
| SECURITY | Security | SECURITY | 30 | no | no | SIA | 16.00 |

Certification values: `PERSONAL_LICENCE`, `SIA`, `FOOD_HYGIENE_L2`, `FOOD_HYGIENE_L3`, `FIRST_AID`, `ALLERGEN_TRAINED`.

**These pay rates are indicative placeholders.** Surface them as editable in Settings and show a small "rates not yet confirmed" note next to any cost total until an admin marks them confirmed.

## 3. The real team — 16 people

Seed exactly these. `skills` is the list of roles that person is signed off for, and it is the hard gate on who can be rostered where — it is not a job title, it is a permission list.

| id | name | department | default role | contract | target/max h | max days | signed off for | certifications | availability |
|---|---|---|---|---|---|---|---|---|---|
| joey | Joey | MANAGEMENT | FLOOR_MANAGER | Salaried | 45 / 48 | 5 | GENERAL_MANAGER, DUTY_MANAGER, FLOOR_MANAGER, BAR_MANAGER, BARTENDER, BARISTA, BARBACK, HOST, WAITER, FOOD_RUNNER, GLASS_COLLECTOR | PERSONAL_LICENCE, FIRST_AID, FOOD_HYGIENE_L2, ALLERGEN_TRAINED | any |
| dominic | Dominic | MANAGEMENT | DUTY_MANAGER | Salaried | 45 / 48 | 5 | GENERAL_MANAGER, DUTY_MANAGER, FLOOR_MANAGER, BAR_MANAGER, BARTENDER, BARISTA, BARBACK, HOST, WAITER, FOOD_RUNNER, GLASS_COLLECTOR | PERSONAL_LICENCE, FIRST_AID, FOOD_HYGIENE_L2, ALLERGEN_TRAINED | any |
| ella | Ella | MANAGEMENT | DUTY_MANAGER | Full time | 40 / 48 | 5 | DUTY_MANAGER, BAR_MANAGER, BARTENDER, BARISTA, WAITER | PERSONAL_LICENCE, FOOD_HYGIENE_L2, ALLERGEN_TRAINED | any |
| carla | Carla | MANAGEMENT | DUTY_MANAGER | Full time | 40 / 48 | 5 | DUTY_MANAGER, FLOOR_MANAGER, BAR_MANAGER, BARTENDER, BARISTA, BARBACK, HOST, WAITER, FOOD_RUNNER, GLASS_COLLECTOR | PERSONAL_LICENCE, FOOD_HYGIENE_L2, ALLERGEN_TRAINED | any |
| eli | Eli | MANAGEMENT | BAR_MANAGER | Full time | 40 / 48 | 5 | DUTY_MANAGER, BAR_MANAGER, BARTENDER, BARISTA, HOST, WAITER, FOOD_RUNNER | PERSONAL_LICENCE, FOOD_HYGIENE_L2, ALLERGEN_TRAINED | any |
| nef | Nef | MANAGEMENT | DUTY_MANAGER | Full time | 40 / 48 | 5 | DUTY_MANAGER, BAR_MANAGER, BARTENDER, BARISTA, HOST, WAITER, FOOD_RUNNER | PERSONAL_LICENCE, FOOD_HYGIENE_L2, ALLERGEN_TRAINED | any |
| john | John | BAR | GLASS_COLLECTOR | Part time | 18 / 20 | 2 | BARTENDER, BARISTA, BARBACK, HOST, WAITER, FOOD_RUNNER, GLASS_COLLECTOR | ALLERGEN_TRAINED | **weekends only (Sat/Sun)** |
| lakpa | Lakpa | FLOOR | WAITER | Full time | 38 / 45 | 5 | FOOD_RUNNER, HOST, WAITER | ALLERGEN_TRAINED | any |
| maria | Maria | FLOOR | FOOD_RUNNER | Part time | 24 / 30 | 4 | FOOD_RUNNER, GLASS_COLLECTOR | ALLERGEN_TRAINED | any |
| oli | Oli | KITCHEN | KITCHEN_LEAD | Salaried | 45 / 48 | 5 | HEAD_CHEF, KITCHEN_LEAD, CHEF, COMMIS_CHEF, KITCHEN_PORTER | FOOD_HYGIENE_L3, FOOD_HYGIENE_L2, FIRST_AID, ALLERGEN_TRAINED | any |
| rahul | Rahul | KITCHEN | KITCHEN_LEAD | Full time | 42 / 48 | 5 | HEAD_CHEF, KITCHEN_LEAD, CHEF, COMMIS_CHEF, KITCHEN_PORTER | FOOD_HYGIENE_L3, FOOD_HYGIENE_L2, ALLERGEN_TRAINED | any |
| samir | Samir | KITCHEN | CHEF | Full time | 40 / 48 | 5 | CHEF, COMMIS_CHEF, KITCHEN_PORTER | FOOD_HYGIENE_L2, ALLERGEN_TRAINED | any |
| zain | Zain | KITCHEN | CHEF | Full time | 40 / 48 | 5 | CHEF, COMMIS_CHEF, KITCHEN_PORTER | FOOD_HYGIENE_L2, ALLERGEN_TRAINED | any |
| christopher | Christopher | KITCHEN | CHEF | Full time | 40 / 48 | 5 | CHEF, COMMIS_CHEF, KITCHEN_PORTER | FOOD_HYGIENE_L2, ALLERGEN_TRAINED | **never Tuesdays** |
| hasan | Hasan | KITCHEN | KITCHEN_PORTER | Part time | 25 / 35 | 5 | KITCHEN_PORTER | — | any |
| ali | Ali | SECURITY | SECURITY | Zero hours | 12 / 24 | 3 | SECURITY | SIA, FIRST_AID | **cannot start before 16:00, cannot work past 00:00** |

Notes to carry into the UI as helper text:
- **Joey and Dominic** are the two most senior people; one of them is normally the person in charge.
- **Lakpa** is signed off for exactly three jobs — food running, host, waitress. Never the bar, never the kitchen.
- **Maria** is signed off for exactly two — food running and glass collecting.
- **Hasan** is pot wash only. **Ali** is the door only.
- Christopher's no-Tuesdays and John's weekends-only are **provisional** — mark them as unconfirmed in the UI so a manager knows to check them.

## 4. Shift templates

Replace demo shifts with these. `min` is the headcount that must be on the floor; an unfilled `min` is a **gap** that must show as a red, un-publishable hole. `max` is the top-up the auto-generator fills only if spare contracted capacity exists. Make these editable in Settings — changing cover levels must not require a code change.

**Mon–Thu (quiet)**
- Kitchen Day, 11:00–17:00, key holder required — KITCHEN_LEAD min 1 max 1; CHEF min 0 max 1
- Kitchen Evening, 16:00–23:00 — CHEF min 1 max 2; KITCHEN_PORTER min 1 max 1
- Front of House Morning, 10:00–17:00, key holder required — DUTY_MANAGER min 1 max 1; BARISTA min 1 max 1; WAITER min 0 max 1
- Front of House Evening, 16:00–00:00, key holder required — DUTY_MANAGER min 1 max 1; BARTENDER min 1 max 2; WAITER min 1 max 2; FOOD_RUNNER min 0 max 1

**Fri & Sat (peak)**
- Kitchen Day, 09:00–17:00, key holder required — KITCHEN_LEAD min 1 max 1; CHEF min 1 max 2
- Kitchen Evening, 16:00–00:00 — KITCHEN_LEAD min 1 max 1; CHEF min 1 max 2; KITCHEN_PORTER min 1 max 1
- Front of House Morning, 09:00–17:00, key holder required — DUTY_MANAGER min 1 max 1; BARISTA min 1 max 1; WAITER min 1 max 2; HOST min 0 max 1
- Front of House Evening, 16:00–00:00, key holder required — DUTY_MANAGER min 1 max 1; BARTENDER min 1 max 2; WAITER min 1 max 2; FOOD_RUNNER min 1 max 1; GLASS_COLLECTOR min 0 max 1
- Door, 20:00–00:00 — SECURITY min 1 max 1

**Sunday**
- Kitchen Day, 09:00–17:00, key holder required — KITCHEN_LEAD min 1 max 1; CHEF min 1 max 2
- Kitchen Evening, 16:00–22:00 — CHEF min 1 max 1; KITCHEN_PORTER min 1 max 1
- Front of House Morning, 09:00–17:00, key holder required — DUTY_MANAGER min 1 max 1; BARISTA min 1 max 1; WAITER min 1 max 2; HOST min 0 max 1
- Front of House Evening, 16:00–23:00, key holder required — DUTY_MANAGER min 1 max 1; BARTENDER min 1 max 1; WAITER min 1 max 1; FOOD_RUNNER min 0 max 1

## 5. The rules — this is what makes it real

Build one shared validation function, e.g. `checkEligibility(staff, shift, weekState)`, and route EVERY write through it: the Add Shift drawer, drag-and-drop on the grid, bulk paste, copy-last-week, and the auto-generator. One implementation only — do not duplicate the rules per screen, or they will drift.

It must **refuse the shift and return a plain-English reason**, never silently save. Hard rules:

| code | rule |
|---|---|
| NO_SKILL | Person is not signed off for that role |
| MISSING_CERTIFICATION | Role needs a certification they do not hold (e.g. SIA for the door) |
| TIME_OFF | Dated absence / approved holiday |
| OUTSIDE_ALLOWED_DAYS | Outside their allowed days (John = weekends only) |
| DAY_UNAVAILABLE | On a day they never work (Christopher = no Tuesdays) |
| EARLIEST_START / LATEST_END | Outside the hours they can work (Ali = 16:00–00:00) |
| NOT_KEY_HOLDER | Shift needs an opener/closer and nobody on it can key-hold |
| DOUBLE_SHIFT | Already on that day, or the times overlap |
| INSUFFICIENT_REST | Under 11 hours between shifts |
| MAX_DAYS_PER_WEEK / MAX_CONSECUTIVE_DAYS | Over their contract day limits |
| CONTRACT_MAX_HOURS | Over their personal weekly cap |
| LEGAL_MAX_HOURS | Over 48 hours |

**Critical detail on rest:** measure it on an absolute timeline, not clock time. A shift finishing 00:00 Saturday and one starting 09:00 Saturday is **9 hours of rest, not 24** — it must be blocked. Any shift whose end time is at or before its start time runs past midnight and belongs to the next day.

**Hours and cost:** paid hours = clock hours minus unpaid break — 30 min once a shift passes 6h, 60 min once it passes 9h. Cost = paid hours × that person's rate. (Your current drawer already shows 09:00–17:00 as 7.5h paid — that is correct, keep it.)

**Grade-down cover:** a Kitchen Lead may be rostered as Chef, Commis or Pot Wash. A Pot Wash may never be rostered up. Same downward-only rule inside each department.

## 6. Make it alive

Everything below must persist to the database and survive a refresh. No mock state, no hardcoded arrays in components.

1. **Auto-generate week** — a button that fills the whole week from the templates. Fill the scarcest roles first (there is exactly one SIA badge and two kitchen leads — place those before the all-rounders get used up). Then top up the `max` slots only with people still under their contracted target.
2. **Gaps explain themselves** — when a required slot cannot be filled, show it in red with the reason each person was ruled out, e.g. *"Fri 09:00–17:00 Waiter — no one available: 8 not signed off, 4 already on that day, 2 under 11h rest, Ella at her 5-day limit."* Never show a blank cell where a gap exists.
3. **Drag and drop with live validation** — dragging a shift onto someone runs the same check and either accepts it or refuses with the reason in a toast. Show a soft warning (not a block) for legal-but-uncomfortable turnarounds under 13 hours.
4. **Who can cover?** — click any shift and get a ranked list of everyone who could take it, each showing the hours it would take them to and a flag for over-target, tight turnaround, or their fifth day. Used when someone calls in sick.
5. **Absence / holiday** — Requests page writes real leave records that the validator reads. Approving a request must immediately flag any shift it now conflicts with.
6. **Publish** — Draft → Published. **Block publish while any required slot is unfilled or any hard rule is breached**, and say which. On publish, freeze the version and give a share link plus a printable A4 view.
7. **Reports** — real numbers only: paid hours and wage cost per person and per department, actual vs contracted target, and a cover-depth report showing how many people are signed off for each role.

## 7. Cover-depth warning to build in

Flag any role with two or fewer people signed off. On today's team that is **General Manager (2), Head Chef (2), Kitchen Lead (2), and Security (1 — only Ali)**. Show it on the dashboard: if Ali is off, the door cannot be covered by anyone.

## 8. Acceptance criteria — I will check these

- [ ] Searching the whole codebase and DB for "Anchor", "Ava Wilson", "Chloe Taylor", "Emma Watson", "Freya Clark", "George Young", "Grace Robinson", "Isla Anderson", "James Cooper", "Mia Johnson" returns **zero** results
- [ ] All 16 real staff exist with correct skills, contracts, certifications and availability
- [ ] Assigning Maria as Bartender is **refused** — "not signed off as Bartender"
- [ ] Assigning Lakpa to any kitchen role is **refused**
- [ ] Assigning anyone but Ali to the door is **refused** — "missing SIA"
- [ ] Christopher cannot be given a Tuesday; John cannot be given a Monday; Ali cannot be given a 09:00 start
- [ ] A shift ending 00:00 Sat followed by one starting 09:00 Sat is **refused** for 9h rest
- [ ] Nobody can be pushed past 48h, past their own contract cap, or past their max days
- [ ] Auto-generate fills the week, and every hole it leaves shows a readable reason
- [ ] Publish is blocked while a required slot is empty
- [ ] Everything survives a hard refresh

Do not invent any staff, rates, or availability beyond what is written above. If something is genuinely missing, leave it clearly blank and marked "needs confirming" rather than filling it with a plausible guess.
