# 182-travel-planner-pro - Travel Planner Pro

Real Node.js backend for destinations, trips and expense splitting. Express serves the frontend from `public/`
and a REST API backed by a JSON file store (`data.json`, auto-created with
seed data on first start). Sample seed data is demo data only; bookings made
through the API are stored locally in `data.json`, no real payment is taken.

Built by MITHAIGHAR TOUFIQ

## How to run

```bash
npm install
npm start
```

Then open http://localhost:3000 in your browser.
Set a different port with the `PORT` environment variable, for example
`PORT=4000 npm start`.

## API endpoints

- GET /health
- GET /api/destinations (filters: region, wishlist=true, q)
- GET /api/destinations/:id
- POST /api/destinations
- PUT /api/destinations/:id
- DELETE /api/destinations/:id
- GET /api/trips
- GET /api/trips/:id
- POST /api/trips
- PUT /api/trips/:id
- DELETE /api/trips/:id
- POST /api/trips/:id/expenses
- DELETE /api/trips/:id/expenses/:expenseId
- GET /api/trips/:id/summary

Validation errors return HTTP 400, missing records return 404, and conflicts
(duplicate records, sold-out tiers, taken seats, fully booked rooms) return 409.

## Example requests

```bash
curl http://localhost:3000/api/destinations
curl -X POST http://localhost:3000/api/trips -H "Content-Type: application/json" -d '{"name":"Goa Trip","destination":"Goa","startDate":"2027-02-01","endDate":"2027-02-04","budget":25000,"members":["Toufiq","Friend"]}'
```

## Notes

- Data is stored in `data.json` next to `server.js`. Delete that file to reset
  back to the seed data. It is listed in `.gitignore`, along with `node_modules`.
- The frontend in `public/` is the original project UI.
