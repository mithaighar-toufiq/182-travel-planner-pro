const express = require('express');
const fs = require('fs');
const path = require('path');
const app = express();
const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, 'data.json');
const CATEGORIES = ['Transport', 'Stay', 'Food', 'Activities', 'Shopping', 'Other'];

function seed() {
  return {
    nextId: 100,
    destinations: [
      { id: 1, name: 'Jaipur', state: 'Rajasthan', region: 'North', bestMonths: 'Oct-Mar', budgetPerDay: 2500, score: 8.8, tags: ['heritage', 'forts'], wishlist: false },
      { id: 2, name: 'Goa', state: 'Goa', region: 'West', bestMonths: 'Nov-Feb', budgetPerDay: 3500, score: 9.0, tags: ['beach', 'nightlife'], wishlist: false },
      { id: 3, name: 'Manali', state: 'Himachal Pradesh', region: 'North', bestMonths: 'Mar-Jun, Oct-Feb', budgetPerDay: 2800, score: 8.6, tags: ['mountains', 'snow'], wishlist: false },
      { id: 4, name: 'Kochi', state: 'Kerala', region: 'South', bestMonths: 'Oct-Mar', budgetPerDay: 2200, score: 8.4, tags: ['backwaters', 'food'], wishlist: false },
      { id: 5, name: 'Hampi', state: 'Karnataka', region: 'South', bestMonths: 'Oct-Feb', budgetPerDay: 1800, score: 8.7, tags: ['heritage', 'ruins'], wishlist: false },
      { id: 6, name: 'Darjeeling', state: 'West Bengal', region: 'East', bestMonths: 'Mar-May, Oct-Dec', budgetPerDay: 2400, score: 8.5, tags: ['tea', 'mountains'], wishlist: false }
    ],
    trips: [
      { id: 1, name: 'Sample Jaipur Weekend', destination: 'Jaipur', startDate: '2027-01-15', endDate: '2027-01-17', budget: 15000, members: ['Toufiq', 'Friend'], expenses: [{ id: 2, category: 'Stay', label: 'Hotel advance', amount: 3000, paidBy: 'Toufiq' }], createdAt: new Date().toISOString() }
    ]
  };
}
let db;
try { db = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')); } catch { db = seed(); save(); }
function save() { fs.writeFileSync(DATA_FILE, JSON.stringify(db, null, 2)); }
function nextId() { return db.nextId++; }
const isDate = d => /^\d{4}-\d{2}-\d{2}$/.test(d || '') && !isNaN(Date.parse(d));
const clean = v => (typeof v === 'string' ? v.trim() : '');

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
app.get('/health', (req, res) => res.json({ status: 'ok', project: '182-travel-planner-pro', timestamp: new Date().toISOString() }));

function validateDestination(b) {
  if (!clean(b.name)) return 'name is required';
  if (!clean(b.state)) return 'state is required';
  if (b.budgetPerDay !== undefined && !(Number(b.budgetPerDay) >= 0)) return 'budgetPerDay must be a number >= 0';
  if (b.score !== undefined && !(Number(b.score) >= 0 && Number(b.score) <= 10)) return 'score must be between 0 and 10';
  return null;
}
app.get('/api/destinations', (req, res) => {
  let list = db.destinations;
  if (req.query.region) list = list.filter(d => d.region.toLowerCase() === String(req.query.region).toLowerCase());
  if (req.query.wishlist === 'true') list = list.filter(d => d.wishlist);
  if (req.query.q) { const q = String(req.query.q).toLowerCase(); list = list.filter(d => (d.name + ' ' + d.state + ' ' + d.tags.join(' ')).toLowerCase().includes(q)); }
  res.json(list);
});
app.get('/api/destinations/:id', (req, res) => {
  const d = db.destinations.find(x => x.id === Number(req.params.id));
  if (!d) return res.status(404).json({ error: 'destination not found' });
  res.json(d);
});
app.post('/api/destinations', (req, res) => {
  const b = req.body || {}; const err = validateDestination(b);
  if (err) return res.status(400).json({ error: err });
  if (db.destinations.some(d => d.name.toLowerCase() === clean(b.name).toLowerCase() && d.state.toLowerCase() === clean(b.state).toLowerCase()))
    return res.status(409).json({ error: 'destination already exists for this state' });
  const d = { id: nextId(), name: clean(b.name), state: clean(b.state), region: clean(b.region) || 'Other', bestMonths: clean(b.bestMonths), budgetPerDay: Number(b.budgetPerDay) || 0, score: Number(b.score) || 0, tags: Array.isArray(b.tags) ? b.tags.map(String) : [], wishlist: !!b.wishlist };
  db.destinations.push(d); save(); res.status(201).json(d);
});
app.put('/api/destinations/:id', (req, res) => {
  const d = db.destinations.find(x => x.id === Number(req.params.id));
  if (!d) return res.status(404).json({ error: 'destination not found' });
  const merged = { ...d, ...(req.body || {}) }; const err = validateDestination(merged);
  if (err) return res.status(400).json({ error: err });
  if (db.destinations.some(x => x.id !== d.id && x.name.toLowerCase() === clean(merged.name).toLowerCase() && x.state.toLowerCase() === clean(merged.state).toLowerCase()))
    return res.status(409).json({ error: 'destination already exists for this state' });
  Object.assign(d, { name: clean(merged.name), state: clean(merged.state), region: clean(merged.region) || 'Other', bestMonths: clean(merged.bestMonths), budgetPerDay: Number(merged.budgetPerDay) || 0, score: Number(merged.score) || 0, tags: Array.isArray(merged.tags) ? merged.tags.map(String) : d.tags, wishlist: !!merged.wishlist });
  save(); res.json(d);
});
app.delete('/api/destinations/:id', (req, res) => {
  const i = db.destinations.findIndex(x => x.id === Number(req.params.id));
  if (i < 0) return res.status(404).json({ error: 'destination not found' });
  const [removed] = db.destinations.splice(i, 1); save(); res.json({ deleted: true, destination: removed });
});

function validateTrip(b) {
  if (!clean(b.name)) return 'name is required';
  if (!clean(b.destination)) return 'destination is required';
  if (!isDate(b.startDate)) return 'startDate is required (YYYY-MM-DD)';
  if (!isDate(b.endDate)) return 'endDate is required (YYYY-MM-DD)';
  if (b.endDate < b.startDate) return 'endDate must not be before startDate';
  if (b.budget !== undefined && !(Number(b.budget) >= 0)) return 'budget must be a number >= 0';
  if (b.members !== undefined && !Array.isArray(b.members)) return 'members must be an array';
  return null;
}
function tripView(t) {
  const spent = t.expenses.reduce((s, e) => s + e.amount, 0);
  const days = Math.round((Date.parse(t.endDate) - Date.parse(t.startDate)) / 86400000) + 1;
  return { ...t, days, spent, remaining: t.budget - spent };
}
app.get('/api/trips', (req, res) => res.json(db.trips.map(tripView)));
app.get('/api/trips/:id', (req, res) => {
  const t = db.trips.find(x => x.id === Number(req.params.id));
  if (!t) return res.status(404).json({ error: 'trip not found' });
  res.json(tripView(t));
});
app.post('/api/trips', (req, res) => {
  const b = req.body || {}; const err = validateTrip(b);
  if (err) return res.status(400).json({ error: err });
  const t = { id: nextId(), name: clean(b.name), destination: clean(b.destination), startDate: b.startDate, endDate: b.endDate, budget: Number(b.budget) || 0, members: Array.isArray(b.members) ? [...new Set(b.members.map(m => clean(m)).filter(Boolean))] : [], expenses: [], createdAt: new Date().toISOString() };
  db.trips.push(t); save(); res.status(201).json(tripView(t));
});
app.put('/api/trips/:id', (req, res) => {
  const t = db.trips.find(x => x.id === Number(req.params.id));
  if (!t) return res.status(404).json({ error: 'trip not found' });
  const merged = { ...t, ...(req.body || {}) }; const err = validateTrip(merged);
  if (err) return res.status(400).json({ error: err });
  Object.assign(t, { name: clean(merged.name), destination: clean(merged.destination), startDate: merged.startDate, endDate: merged.endDate, budget: Number(merged.budget) || 0, members: Array.isArray(merged.members) ? [...new Set(merged.members.map(m => clean(m)).filter(Boolean))] : t.members });
  save(); res.json(tripView(t));
});
app.delete('/api/trips/:id', (req, res) => {
  const i = db.trips.findIndex(x => x.id === Number(req.params.id));
  if (i < 0) return res.status(404).json({ error: 'trip not found' });
  const [removed] = db.trips.splice(i, 1); save(); res.json({ deleted: true, trip: removed });
});
app.post('/api/trips/:id/expenses', (req, res) => {
  const t = db.trips.find(x => x.id === Number(req.params.id));
  if (!t) return res.status(404).json({ error: 'trip not found' });
  const b = req.body || {};
  if (!CATEGORIES.includes(b.category)) return res.status(400).json({ error: 'category must be one of: ' + CATEGORIES.join(', ') });
  if (!clean(b.label)) return res.status(400).json({ error: 'label is required' });
  if (!(Number(b.amount) > 0)) return res.status(400).json({ error: 'amount must be a number > 0' });
  const expense = { id: nextId(), category: b.category, label: clean(b.label), amount: Number(b.amount), paidBy: clean(b.paidBy) || null };
  t.expenses.push(expense); save(); res.status(201).json(expense);
});
app.delete('/api/trips/:id/expenses/:expenseId', (req, res) => {
  const t = db.trips.find(x => x.id === Number(req.params.id));
  if (!t) return res.status(404).json({ error: 'trip not found' });
  const i = t.expenses.findIndex(e => e.id === Number(req.params.expenseId));
  if (i < 0) return res.status(404).json({ error: 'expense not found' });
  const [removed] = t.expenses.splice(i, 1); save(); res.json({ deleted: true, expense: removed });
});
app.get('/api/trips/:id/summary', (req, res) => {
  const t = db.trips.find(x => x.id === Number(req.params.id));
  if (!t) return res.status(404).json({ error: 'trip not found' });
  const byCategory = {}; CATEGORIES.forEach(c => { byCategory[c] = 0; });
  t.expenses.forEach(e => { byCategory[e.category] = (byCategory[e.category] || 0) + e.amount; });
  const view = tripView(t);
  const perPerson = t.members.length ? Math.round((view.spent / t.members.length) * 100) / 100 : view.spent;
  res.json({ tripId: t.id, days: view.days, budget: t.budget, spent: view.spent, remaining: view.remaining, byCategory, members: t.members, perPersonShare: perPerson });
});

app.use('/api', (req, res) => res.status(404).json({ error: 'route not found' }));
app.use((err, req, res, next) => res.status(400).json({ error: 'invalid JSON body' }));
app.listen(PORT, () => console.log('182-travel-planner-pro listening on port ' + PORT));
