# Bolt prompt 2 — bookings on the rota, and shifts staff can claim themselves

Paste everything below into Bolt as one message. It assumes prompt 1
(`docs/BOLT_PROMPT.md`) has already been applied — the real 16 staff, the 17
roles, the shift templates and `checkEligibility()` all exist.

---

The rota now has our real people in it. Next: put our bookings on the same grid,
and let staff claim open shifts from their own phone instead of a manager
chasing them. Everything below must persist to the database and survive a
refresh — no mock state, no hardcoded arrays.

## 1. Accounts — build this first, everything else depends on it

Every staff member needs a login. Add auth with three levels:

| level | who | can see | can do |
|---|---|---|---|
| `admin` | Joey, Dominic | everything | everything, incl. rates and settings |
| `manager` | Ella, Carla, Eli, Nef | everything | build/publish rotas, approve leave and claims |
| `staff` | everyone else | **their own shifts, the published week, and open shifts they are eligible for** | claim an open shift, request leave, swap requests |

Enforce this in the database with row-level security, not just by hiding buttons
in the UI. A `staff` user must not be able to read other people's pay, and must
not be able to write a shift for anyone but themselves.

Invite flow: an admin sends an invite to a phone number or email, the person sets
a password, and their account links to their existing staff record. Do not create
duplicate people.

## 2. Bookings on the rota

Add a `bookings` table and show bookings **on the same week grid as the rota**, in
a pinned "Bookings" band above the staff rows.

Booking fields: `date`, `start_time`, `end_time`, `party_name`, `covers` (number
of people), `area` (Restaurant / Bar / Private Room / Garden), `status`
(enquiry / confirmed / seated / cancelled / no-show), `notes`, `contact`,
`pre_order` (free text or attached file), `deposit_paid`.

How it must look:

- Each booking is a **green block** on its day, positioned and sized by its
  actual times — a 12:00–15:00 booking and a 17:00–19:00 booking are two separate
  green blocks on the same day, not one lump.
- The block shows `covers` and the party name, e.g. **"Hall party · 24 · 17:00–19:00"**.
- Colour by status: confirmed = solid green, enquiry = green outline only,
  cancelled = struck through and grey, no-show = grey. Only confirmed bookings
  count towards the staffing numbers below.
- Clicking the day opens the day's full booking list with pre-orders.
- The whole team sees this band on the published rota — that is the point. Everyone
  should be able to look at one screen and see both who is on and what is coming in.

**Booking-aware staffing** — this is why bookings belong next to the rota:

- Settings holds a covers-per-head ratio per department (default: 1 front-of-house
  head per 15 covers, 1 kitchen head per 20 covers, both editable).
- For each hour of each day, compare confirmed covers in that hour against the
  headcount rostered in that hour.
- When a day is under-staffed for its bookings, show an **amber warning on that
  day** — *"Sat 28th: 96 covers 18:00–21:00, 4 FOH on — suggest 6"*. Amber, not red:
  it is advice, not a rule breach. It must never block publishing.
- Auto-generate should read this too: on a day with heavy confirmed bookings, fill
  up to the template `max` rather than stopping at `min`.

## 3. Open shifts staff can claim

This replaces the manager ringing round.

**Offering.** Any required slot with nobody on it is an open shift. A manager
presses **Offer to team** on it (or offers all open shifts for the week at once).
The app must not blast everyone — run `checkEligibility()` for every staff member
against that shift and offer it **only to the people who would legally and validly
pass**. Someone not signed off for the role, on holiday, already working that day,
or who would breach 11h rest must never be offered it.

The offer carries a deadline (default 24h, editable).

**Claiming.** The offered staff see it in the app and in their notification:

> *"Open shift — Thursday 27th, 16:00–00:00, Bartender. 7.5h paid. Tap to claim."*

Tapping **Claim** must:

1. Re-run `checkEligibility()` **at the moment of the claim**, not at the moment of
   the offer — the week has moved since. If they have picked up another shift in
   between and this one now breaks rest or their hours cap, refuse it with the
   plain-English reason.
2. Be atomic in the database — a conditional write that only succeeds if the slot
   is still empty. Two people tapping at the same second must produce one winner
   and one *"sorry, this was just taken by Nef"*, never a double-booking.
3. On success: the cell fills with their name and **turns green**, the open-shift
   count drops, the offer closes for everyone else, the claimer gets a
   confirmation, and the managers get a notification.

**Approval mode.** A per-venue setting `claims_require_approval`. When on, a claim
becomes a *pending* shift shown hatched on the grid until a manager approves it;
when off, the claim is final immediately. Default it **on** — it is easy to turn
off once you trust it.

**When nobody claims it.** At the deadline, don't let it go quiet:

- Notify the managers: *"Thursday 16:00 Bartender — offered to 6, unclaimed, 26 hours to go."*
- Show the manager the ranked **who can cover** list — including the people who
  were valid but would go over target, or who would be on their fifth day, each
  labelled with exactly that. These are decisions a human makes, so surface them,
  never auto-assign them.
- If literally nobody in the team can legally take it, say so plainly and show the
  count of each reason. That is a recruitment fact, not a bug.
- Escalate again 4 hours before the shift starts.

**Swaps.** Same machinery in reverse: a staff member offers a shift they hold,
eligible colleagues can take it, and the swap only completes if
`checkEligibility()` passes for the person taking it. A manager approves it if
`claims_require_approval` is on.

## 4. Notifications to their phones

Build the notification system as one service with a pluggable channel, so channels
can be added without touching the rest of the app.

**Channels, in the order they should be built:**

1. **In-app** — a bell with unread count. Works immediately, no cost, no setup.
2. **Web push (PWA)** — make the app installable to the home screen and send real
   push notifications. Free, and it covers Android fully and iOS 16.4+ once the
   user has added the app to their home screen. This is the realistic "it goes to
   everybody's phone" answer.
3. **Email** — cheap fallback for anyone who has not installed the app.
4. **SMS / WhatsApp** — leave the adapter interface in place but do not wire a
   provider yet: it needs a paid account and verified phone numbers. Make it a
   Settings toggle that says "not configured".

**The notifications themselves:**

| trigger | goes to | example |
|---|---|---|
| Rota published | everyone rostered | *"Your rota for 24–30 Aug is out — you're on 4 shifts, 32h."* |
| Shift reminder | the person on it | *"Your shift starts tomorrow at 09:00 — Barista, 09:00–17:00."* and again 3h before |
| Your shift changed | the person on it | *"Your Friday shift moved to 16:00–00:00."* |
| Open shift offered | eligible staff only | *"Open shift Thursday 16:00–00:00 Bartender — tap to claim."* |
| Claim confirmed | claimer + managers | *"Nef claimed Thursday 16:00–00:00 Bartender."* |
| Unclaimed at deadline | managers | *"Thursday Bartender still open."* |
| Leave request / decision | manager / requester | |
| Booking added to a published week | managers | *"New booking Sat 29th, 24 covers 17:00."* |

Reminder timings and quiet hours (default: send nothing 22:00–07:00 except an
under-4-hours escalation) must be editable in Settings, per person where it makes
sense.

## 5. My week — the staff phone view

A `staff` user landing on their phone should see, without hunting:

- **Next shift** big at the top — day, times, role, and who else is on with them.
- Their week: shifts, total paid hours, and their contracted target.
- **Open shifts they can claim**, with a Claim button. Nothing they cannot claim.
- The day's bookings for any day they are working — so they arrive knowing there
  are 96 covers at 18:00.
- Request leave; offer a shift for swap.
- Nothing about anyone's pay but their own.

## 6. Acceptance criteria — I will check these

- [ ] A `staff` login can see their own shifts and the published rota, and **cannot** read another person's pay or write a shift for anyone else — verified against the database, not just the UI
- [ ] Bookings appear as green blocks on the week grid, sized to their real times, with covers and party name, and two bookings on one day render as two separate blocks
- [ ] A cancelled booking stops counting towards staffing; an enquiry does not count either
- [ ] A day with 96 confirmed covers and 4 FOH rostered shows an amber under-staffed warning, and publishing is still allowed
- [ ] **Offer to team** on an open Bartender shift offers it to bartenders who are free, and does **not** offer it to Maria, Lakpa, Hasan, anyone on leave, or anyone already working that day
- [ ] Claiming turns the cell green, drops the open count, and closes the offer for everyone else
- [ ] Two simultaneous claims produce exactly one winner — test it
- [ ] A claim that has become invalid since the offer (rest, hours cap, another shift picked up in between) is refused with the reason
- [ ] With `claims_require_approval` on, a claim shows as pending until a manager approves
- [ ] An unclaimed shift escalates to managers at the deadline with the ranked cover list
- [ ] The app installs to a phone home screen and delivers a real push notification
- [ ] Everything survives a hard refresh, and nothing above is mock data

## 7. Do not

- Do not offer a shift to someone `checkEligibility()` would refuse — the whole
  value of claiming is that nothing invalid can reach the rota.
- Do not auto-assign anyone as an escalation. A human decides who works over target.
- Do not duplicate the eligibility rules in the claim path. It is the same one
  function that the drawer, the drag-and-drop and the auto-generator already use.
- Do not invent staff, rates, phone numbers or bookings. Seed zero bookings and let
  us enter the real ones.
