# #182 Travel Planner Pro — Advanced

**YatraDesk** — an offline travel planner for Indian trips: a destination
browser with sample budget estimates, a trip builder with day-by-day
itinerary, INR budget tracking with equal expense splitting and settlement,
and packing checklists.

Built by MITHAIGHAR TOUFIQ

## How to run

Double-click `index.html`. It works fully offline via `file://` — no server,
no internet, no CDN, no external fonts or images. Your data is stored in your
browser's localStorage on this device only.

## Features

- **Destinations** — 12 seeded Indian destinations (Jaipur, Goa, Manali,
  Varanasi, Kochi, Udaipur, Rishikesh, Mysuru, Hampi, Darjeeling, Amritsar,
  Pondicherry) with state, region, best months, sample estimated budget in
  INR per person per day, a score out of 10 and tags. Search by place, state
  or tag; filter by region and budget band; sort by name, budget or score;
  wishlist toggle with wishlist-only filter. Full CRUD for custom
  destinations with validation. "Plan trip here" pre-fills the trip form
  with a 3-day budget estimate.
- **Trip builder** — create/edit/delete trips with name, destination, start
  and end dates (end-before-start and over-60-day trips rejected), total
  budget in INR and traveller names (comma separated, duplicates removed).
  Editing a trip to fewer days trims out-of-range itinerary items.
- **Itinerary day planner** — per-day blocks with real calendar dates,
  time-ordered items (title, place, estimated cost, notes), per-day and
  whole-trip planned-cost totals, add/edit/delete with day-range validation.
- **Budget tracker** — budget vs spent vs remaining, percent-used bar that
  flags over-budget, per-person share, and spending-by-category bars
  (Transport, Stay, Food, Activities, Shopping, Other).
- **Expense split** — every expense records who paid; balances show paid vs
  equal share per person, and a greedy settlement table lists the minimum
  set of "who pays whom" transfers. Members removed from a trip who still
  paid expenses are kept in the calculation so nobody's money disappears.
- **Packing checklist** — per-trip list with Essentials / Beach / Winter /
  Documents templates (duplicates skipped), custom items, tick-off progress
  bar, untick-all and remove-ticked actions.
- Money is shown in INR with Indian digit grouping (for example
  INR 1,00,000). All user text is HTML-escaped before rendering (XSS-safe).
  localStorage access is guarded with try/catch.

## Architecture

- `index.html` — structure, inline SVG compass logo, disclaimer banner, tabs.
- `style.css` — deep navy + sand + teal design, responsive layout.
- `script.js` — single-file app: seed data, guarded persistence, pure
  functions for trip days, member parsing, category totals, balances and
  settlement, render functions per tab. `window.TravelApp` exposes the pure
  functions for automated checks.

## Honest limits

- Planning tool only — no bookings, tickets, payments, maps or live prices.
  Destination budgets and scores are rough sample estimates; real costs vary
  by season, city and booking time. Verify prices and availability yourself.
- Expense split is equal-share only; unequal shares (for example one person
  skipping an activity) are not modelled.
- No accounts or sync; data lives in one browser's localStorage and is lost
  if site data is cleared.
