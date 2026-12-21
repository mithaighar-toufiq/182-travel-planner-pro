"use strict";
/* YatraDesk - #182 Travel Planner Pro (Advanced)
   Offline, no APIs. Planning only - no bookings or payments. */

var STORAGE_KEY = "tousi182.yatradesk.v1";
var EXPENSE_CATEGORIES = ["Transport", "Stay", "Food", "Activities", "Shopping", "Other"];
var PACKING_TEMPLATES = {
  Essentials: ["ID proof (Aadhaar / passport)", "Phone charger", "Power bank", "Toiletries kit", "Medicines", "Cash + UPI ready", "Water bottle", "Comfortable shoes"],
  Beach: ["Swimwear", "Sunscreen", "Sunglasses", "Towel", "Slippers", "Dry bag for phone"],
  Winter: ["Warm jacket", "Thermal innerwear", "Gloves", "Woollen cap", "Lip balm"],
  Documents: ["Train / flight tickets", "Hotel booking printout", "Driving licence (if renting)", "Emergency contact list"]
};

function uid() { return "id" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}
function fmtINR(n) {
  var rounded = Math.round(n * 100) / 100;
  var text = rounded.toLocaleString("en-IN", { maximumFractionDigits: 2 });
  return "INR " + text;
}
function parseDate(s) {
  var d = new Date(s + "T00:00:00");
  return isNaN(d.getTime()) ? null : d;
}
function dateStr(d) {
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}
function addDays(s, n) {
  var d = parseDate(s);
  if (!d) return s;
  d.setDate(d.getDate() + n);
  return dateStr(d);
}

/* ---------- pure trip math ---------- */
function tripDays(start, end) {
  var a = parseDate(start), b = parseDate(end);
  if (!a || !b) return 0;
  return Math.round((b - a) / 86400000) + 1;
}
function parseMembers(text) {
  var seen = {}, members = [];
  String(text || "").split(",").forEach(function (part) {
    var name = part.trim();
    if (name && !seen[name.toLowerCase()]) { seen[name.toLowerCase()] = true; members.push(name); }
  });
  return members;
}
function expenseTotal(expenses) {
  return expenses.reduce(function (s, e) { return s + e.amount; }, 0);
}
function categoryTotals(expenses) {
  var totals = {};
  EXPENSE_CATEGORIES.forEach(function (c) { totals[c] = 0; });
  expenses.forEach(function (e) {
    if (!(e.category in totals)) totals[e.category] = 0;
    totals[e.category] += e.amount;
  });
  return totals;
}
function computeBalances(expenses, members) {
  var people = members.slice();
  expenses.forEach(function (e) {
    if (people.indexOf(e.paidBy) < 0) people.push(e.paidBy);
  });
  var total = expenseTotal(expenses);
  var share = people.length ? total / people.length : 0;
  return people.map(function (name) {
    var paid = expenses.filter(function (e) { return e.paidBy === name; })
      .reduce(function (s, e) { return s + e.amount; }, 0);
    return { name: name, paid: paid, share: share, balance: paid - share };
  });
}
function computeSettlement(expenses, members) {
  var balances = computeBalances(expenses, members).map(function (b) {
    return { name: b.name, balance: Math.round(b.balance * 100) / 100 };
  });
  var debtors = balances.filter(function (b) { return b.balance < -0.005; })
    .sort(function (a, b) { return a.balance - b.balance; });
  var creditors = balances.filter(function (b) { return b.balance > 0.005; })
    .sort(function (a, b) { return b.balance - a.balance; });
  var transfers = [];
  var i = 0, j = 0;
  while (i < debtors.length && j < creditors.length) {
    var amount = Math.min(-debtors[i].balance, creditors[j].balance);
    amount = Math.round(amount * 100) / 100;
    if (amount > 0) transfers.push({ from: debtors[i].name, to: creditors[j].name, amount: amount });
    debtors[i].balance = Math.round((debtors[i].balance + amount) * 100) / 100;
    creditors[j].balance = Math.round((creditors[j].balance - amount) * 100) / 100;
    if (Math.abs(debtors[i].balance) < 0.01) i++;
    if (Math.abs(creditors[j].balance) < 0.01) j++;
  }
  return transfers;
}
function itineraryDayTotals(trip) {
  var totals = {};
  trip.itinerary.forEach(function (item) {
    totals[item.day] = (totals[item.day] || 0) + (item.cost || 0);
  });
  return totals;
}

/* ---------- seed data (sample estimates) ---------- */
function seedState() {
  var rows = [
    ["Jaipur", "Rajasthan", "North", "Oct - Mar", 2200, 8.6, "heritage, forts, food", "Pink City forts, palaces and bazaars. Hawa Mahal, Amber Fort and old-city food walks."],
    ["Goa", "Goa", "West", "Nov - Feb", 3000, 9.0, "beach, nightlife, seafood", "Beaches, shacks and Portuguese-era lanes. North for buzz, South for quiet."],
    ["Manali", "Himachal Pradesh", "North", "Mar - Jun, Oct - Feb", 2400, 8.8, "hills, snow, adventure", "Mountain town on the Beas river; Solang Valley and Old Manali cafes."],
    ["Varanasi", "Uttar Pradesh", "North", "Oct - Mar", 1600, 8.4, "spiritual, ghats, heritage", "Ganga ghats, morning boat rides and the evening aarti."],
    ["Kochi", "Kerala", "South", "Oct - Mar", 2100, 8.5, "backwaters, heritage, seafood", "Fort Kochi Chinese fishing nets, spice markets and cafe streets."],
    ["Udaipur", "Rajasthan", "North", "Sep - Mar", 2600, 8.9, "lakes, palaces, romantic", "City of Lakes; lake palaces, ghats and rooftop views."],
    ["Rishikesh", "Uttarakhand", "North", "Sep - Jun", 1800, 8.7, "river, yoga, adventure", "Ganga rafting, yoga schools and the Laxman Jhula bridge."],
    ["Mysuru", "Karnataka", "South", "Oct - Feb", 1700, 8.3, "palace, heritage, food", "Mysore Palace, Chamundi Hills and famous masala dosa."],
    ["Hampi", "Karnataka", "South", "Oct - Feb", 1500, 8.8, "ruins, heritage, boulders", "Vijayanagara ruins among giant boulders; rent a cycle and explore."],
    ["Darjeeling", "West Bengal", "East", "Mar - May, Oct - Nov", 2000, 8.4, "hills, tea, toy train", "Tea gardens, Himalayan views and the heritage toy train."],
    ["Amritsar", "Punjab", "North", "Oct - Mar", 1700, 8.9, "spiritual, food, heritage", "Golden Temple, langar and legendary Punjabi food streets."],
    ["Pondicherry", "Puducherry", "South", "Oct - Mar", 2300, 8.5, "beach, french quarter, cafes", "French Quarter lanes, Promenade beach and Auroville nearby."]
  ];
  var destinations = rows.map(function (r) {
    return { id: uid(), name: r[0], state: r[1], region: r[2], months: r[3], dailyBudget: r[4],
      score: r[5], tags: r[6], desc: r[7], custom: false, wishlist: false };
  });
  var start = addDays(dateStr(new Date()), 30);
  var trip = {
    id: uid(),
    name: "Goa Trip (sample)",
    destination: "Goa",
    start: start,
    end: addDays(start, 2),
    budget: 30000,
    members: ["Toufiq", "Raees", "Imran"],
    itinerary: [
      { id: uid(), day: 1, time: "10:00", title: "Arrive and check in", place: "Baga", cost: 0, notes: "Sample item" },
      { id: uid(), day: 1, time: "17:00", title: "Sunset at beach", place: "Baga Beach", cost: 300, notes: "" },
      { id: uid(), day: 2, time: "09:00", title: "Old Goa churches", place: "Old Goa", cost: 800, notes: "Rent scooters" },
      { id: uid(), day: 3, time: "11:00", title: "Souvenir shopping", place: "Mapusa Market", cost: 1500, notes: "" }
    ],
    expenses: [
      { id: uid(), label: "Hotel advance (sample)", category: "Stay", amount: 6000, paidBy: "Toufiq" },
      { id: uid(), label: "Train tickets (sample)", category: "Transport", amount: 4500, paidBy: "Raees" },
      { id: uid(), label: "Beach shack dinner (sample)", category: "Food", amount: 2400, paidBy: "Imran" }
    ],
    packing: PACKING_TEMPLATES.Essentials.map(function (label) {
      return { id: uid(), label: label, done: false };
    })
  };
  return { destinations: destinations, trips: [trip], selectedTripId: trip.id };
}

/* ---------- persistence (guarded for local file use) ---------- */
var state = null;
function loadState() {
  try {
    var raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      var parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.destinations) && Array.isArray(parsed.trips)) return parsed;
    }
  } catch (e) { /* fall through to seed */ }
  return seedState();
}
function saveState() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* ignore */ }
}

/* ---------- DOM helpers ---------- */
function $(id) { return document.getElementById(id); }
var editingDestId = null;
var editingTripId = null;
var editingItinId = null;
var editingExpenseId = null;
function destById(id) { return state.destinations.filter(function (x) { return x.id === id; })[0] || null; }
function selectedTrip() {
  return state.trips.filter(function (t) { return t.id === state.selectedTripId; })[0] || state.trips[0] || null;
}

function renderHeader() {
  $("statTrips").textContent = state.trips.length;
  $("statWishlist").textContent = state.destinations.filter(function (x) { return x.wishlist; }).length;
  var trip = selectedTrip();
  if (trip && trip.budget > 0) {
    $("statBudgetUsed").textContent = Math.round((expenseTotal(trip.expenses) / trip.budget) * 100) + "%";
  } else {
    $("statBudgetUsed").textContent = "-";
  }
}

/* ---------- destinations ---------- */
function fillRegionOptions() {
  var regions = [];
  state.destinations.forEach(function (x) { if (regions.indexOf(x.region) < 0) regions.push(x.region); });
  regions.sort();
  var sel = $("destRegion"), val = sel.value;
  sel.innerHTML = '<option value="">All regions</option>' + regions.map(function (r) {
    return '<option value="' + esc(r) + '">' + esc(r) + " India</option>";
  }).join("");
  sel.value = val;
}
function renderDestinations() {
  fillRegionOptions();
  var q = $("destSearch").value.trim().toLowerCase();
  var region = $("destRegion").value, budget = $("destBudget").value, sort = $("destSort").value;
  var wishOnly = $("destWishOnly").checked;
  var list = state.destinations.filter(function (x) {
    if (region && x.region !== region) return false;
    if (wishOnly && !x.wishlist) return false;
    if (budget === "low" && x.dailyBudget >= 2000) return false;
    if (budget === "mid" && (x.dailyBudget < 2000 || x.dailyBudget > 3500)) return false;
    if (budget === "high" && x.dailyBudget <= 3500) return false;
    if (q && (x.name + " " + x.state + " " + x.tags).toLowerCase().indexOf(q) < 0) return false;
    return true;
  });
  if (sort === "budget-asc") list.sort(function (a, b) { return a.dailyBudget - b.dailyBudget; });
  else if (sort === "budget-desc") list.sort(function (a, b) { return b.dailyBudget - a.dailyBudget; });
  else if (sort === "score-desc") list.sort(function (a, b) { return b.score - a.score; });
  else list.sort(function (a, b) { return a.name.localeCompare(b.name); });
  $("destCount").textContent = "Showing " + list.length + " of " + state.destinations.length +
    " destinations. Budgets are sample estimates per person per day.";
  $("destEmpty").hidden = list.length > 0;
  $("destGrid").innerHTML = list.map(function (x) {
    return '<article class="card"><h3>' + esc(x.name) + '</h3>' +
      '<div class="tags"><span class="tag">' + esc(x.state) + '</span><span class="tag">' + esc(x.region) +
      ' India</span><span class="tag amber">Score ' + x.score + "/10</span>" +
      (x.custom ? '<span class="tag amber">Custom</span>' : "") + "</div>" +
      "<p>" + esc(x.desc || "") + "</p>" +
      "<p><strong>" + fmtINR(x.dailyBudget) + "/day</strong> (est.) · Best: " + esc(x.months || "year-round") + "</p>" +
      '<p class="small">Tags: ' + esc(x.tags || "-") + "</p>" +
      '<div class="row"><button type="button" class="btn mini" data-wish="' + x.id + '">' +
      (x.wishlist ? "Remove from wishlist" : "Add to wishlist") + "</button>" +
      '<button type="button" class="btn mini primary" data-plan-here="' + x.id + '">Plan trip here</button></div>' +
      '<div class="row"><button type="button" class="btn mini" data-edit-dest="' + x.id + '">Edit</button>' +
      '<button type="button" class="btn mini danger" data-del-dest="' + x.id + '">Delete</button></div></article>';
  }).join("");
  renderHeader();
}

/* ---------- trips + itinerary ---------- */
function renderTrips() {
  var trip = selectedTrip();
  $("tripEmpty").hidden = state.trips.length > 0;
  $("tripList").innerHTML = state.trips.map(function (t) {
    var days = tripDays(t.start, t.end);
    return '<div class="list-item' + (trip && t.id === trip.id ? " selected" : "") + '">' +
      "<h4>" + esc(t.name) + "</h4><p>" + esc(t.destination) + " · " + esc(t.start) + " to " + esc(t.end) +
      " (" + days + " days) · " + t.members.length + " travellers · Budget " + fmtINR(t.budget) + "</p>" +
      '<div class="row" style="margin-top:8px"><button type="button" class="btn mini" data-open-trip="' + t.id + '">Open</button>' +
      '<button type="button" class="btn mini" data-edit-trip="' + t.id + '">Edit</button>' +
      '<button type="button" class="btn mini danger" data-del-trip="' + t.id + '">Delete</button></div></div>';
  }).join("");
  renderTripDetail();
  renderBudget();
  renderPacking();
  renderHeader();
}
function renderTripDetail() {
  var trip = selectedTrip();
  var area = $("tripDetail");
  if (!trip) {
    area.innerHTML = "<h2>Itinerary</h2><p class='muted'>Create a trip to start building its day-by-day itinerary.</p>";
    return;
  }
  var days = tripDays(trip.start, trip.end);
  var dayTotals = itineraryDayTotals(trip);
  var itinTotal = trip.itinerary.reduce(function (s, i) { return s + (i.cost || 0); }, 0);
  var dayBlocks = "";
  for (var day = 1; day <= days; day++) {
    var items = trip.itinerary.filter(function (i) { return i.day === day; })
      .sort(function (a, b) { return (a.time || "99:99").localeCompare(b.time || "99:99"); });
    dayBlocks += '<div class="day-block"><div class="day-head"><h4>Day ' + day + " · " +
      esc(addDays(trip.start, day - 1)) + '</h4><span class="muted">Planned cost ' +
      fmtINR(dayTotals[day] || 0) + "</span></div>" +
      (items.length ? items.map(function (item) {
        return '<div class="itin-item"><span><strong>' + esc(item.time || "--:--") + "</strong> " +
          esc(item.title) + (item.place ? ' <span class="muted">at ' + esc(item.place) + "</span>" : "") +
          (item.notes ? '<br><span class="muted small">' + esc(item.notes) + "</span>" : "") +
          '</span><span class="row"><strong>' + fmtINR(item.cost || 0) + "</strong>" +
          '<button type="button" class="btn mini" data-edit-itin="' + item.id + '">Edit</button>' +
          '<button type="button" class="btn mini danger" data-del-itin="' + item.id + '">Delete</button></span></div>';
      }).join("") : '<p class="muted small">Nothing planned for this day yet.</p>') + "</div>";
  }
  area.innerHTML =
    "<h2>" + esc(trip.name) + " — itinerary</h2>" +
    '<div class="stat-grid">' +
    '<div class="stat-box"><strong>' + days + "</strong><span>Days</span></div>" +
    '<div class="stat-box"><strong>' + trip.members.length + "</strong><span>Travellers</span></div>" +
    '<div class="stat-box"><strong>' + fmtINR(trip.budget) + "</strong><span>Total budget</span></div>" +
    '<div class="stat-box"><strong>' + fmtINR(itinTotal) + "</strong><span>Itinerary planned cost</span></div></div>" +
    "<p class='muted'>Travellers: " + esc(trip.members.join(", ")) + "</p>" +
    dayBlocks +
    '<form id="itinForm"><h3 id="itinFormTitle">Add itinerary item</h3><div class="grid-form">' +
    '<label>Day (1-' + days + ') *<input id="fItinDay" type="number" min="1" max="' + days + '" step="1" value="1"></label>' +
    '<label>Time<input id="fItinTime" type="time"></label>' +
    '<label>Title *<input id="fItinTitle" type="text" maxlength="70" placeholder="e.g. Amber Fort visit"></label>' +
    '<label>Place<input id="fItinPlace" type="text" maxlength="60" placeholder="e.g. Amber"></label>' +
    '<label>Est. cost (INR)<input id="fItinCost" type="number" min="0" max="1000000" step="10" value="0"></label>' +
    '<label>Notes<input id="fItinNotes" type="text" maxlength="120"></label></div>' +
    '<p class="error" id="itinError" role="alert"></p>' +
    '<div class="row"><button type="submit" class="btn primary">Save item</button>' +
    '<button type="button" class="btn" id="btnCancelItin" hidden>Cancel edit</button></div></form>';
  $("itinForm").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var day = parseInt($("fItinDay").value, 10);
    var title = $("fItinTitle").value.trim();
    var cost = parseFloat($("fItinCost").value);
    if (isNaN(day) || day < 1 || day > days) { $("itinError").textContent = "Day must be between 1 and " + days + " for this trip."; return; }
    if (title.length < 2) { $("itinError").textContent = "Title must be at least 2 characters."; return; }
    if (isNaN(cost) || cost < 0) { $("itinError").textContent = "Cost cannot be negative."; return; }
    var data = { day: day, time: $("fItinTime").value, title: title,
      place: $("fItinPlace").value.trim(), cost: cost, notes: $("fItinNotes").value.trim() };
    if (editingItinId) {
      var target = trip.itinerary.filter(function (i) { return i.id === editingItinId; })[0];
      if (target) Object.assign(target, data);
      editingItinId = null;
    } else {
      trip.itinerary.push(Object.assign({ id: uid() }, data));
    }
    saveState(); renderTrips();
  });
  $("btnCancelItin").addEventListener("click", function () { editingItinId = null; renderTripDetail(); });
}

/* ---------- budget + split ---------- */
function renderBudget() {
  var trip = selectedTrip();
  var area = $("budgetArea");
  if (!trip) {
    area.innerHTML = "<div class='panel'><h2>Budget + expense split</h2><p class='muted'>Create a trip first, then track its expenses here.</p></div>";
    return;
  }
  var total = expenseTotal(trip.expenses);
  var pct = trip.budget > 0 ? Math.round((total / trip.budget) * 100) : 0;
  var cats = categoryTotals(trip.expenses);
  var maxCat = Math.max(1, Math.max.apply(null, EXPENSE_CATEGORIES.map(function (c) { return cats[c]; })));
  var balances = computeBalances(trip.expenses, trip.members);
  var settlement = computeSettlement(trip.expenses, trip.members);
  var memberOptions = trip.members.map(function (m) {
    return '<option value="' + esc(m) + '">' + esc(m) + "</option>";
  }).join("");
  area.innerHTML =
    '<div class="split"><section class="panel">' +
    "<h2>" + esc(trip.name) + " — budget</h2>" +
    '<div class="stat-grid">' +
    '<div class="stat-box"><strong>' + fmtINR(trip.budget) + "</strong><span>Budget</span></div>" +
    '<div class="stat-box"><strong>' + fmtINR(total) + "</strong><span>Spent so far</span></div>" +
    '<div class="stat-box"><strong>' + fmtINR(trip.budget - total) + "</strong><span>Remaining</span></div>" +
    '<div class="stat-box"><strong>' + (trip.members.length ? fmtINR(total / trip.members.length) : "-") +
    "</strong><span>Per person share</span></div></div>" +
    '<div class="progress"><div class="progress-fill' + (pct > 100 ? " over" : "") +
    '" style="width:' + Math.min(100, pct) + '%"></div></div>' +
    '<p class="muted">' + pct + "% of budget used" + (pct > 100 ? " — over budget." : ".") + "</p>" +
    "<h3>Spending by category</h3>" +
    EXPENSE_CATEGORIES.map(function (c) {
      return '<div class="cat-row"><span>' + c + '</span><div class="cat-track"><div class="cat-fill" style="width:' +
        Math.round((cats[c] / maxCat) * 100) + '%"></div></div><span>' + fmtINR(cats[c]) + "</span></div>";
    }).join("") +
    '<form id="expenseForm"><h3 id="expenseFormTitle">Add expense</h3><div class="grid-form">' +
    '<label>What for *<input id="fExpLabel" type="text" maxlength="70" placeholder="e.g. Hotel, 2 nights"></label>' +
    '<label>Category<select id="fExpCat">' + EXPENSE_CATEGORIES.map(function (c) {
      return "<option>" + c + "</option>";
    }).join("") + "</select></label>" +
    '<label>Amount (INR) *<input id="fExpAmount" type="number" min="1" max="10000000" step="1" placeholder="e.g. 3500"></label>' +
    '<label>Paid by<select id="fExpPaidBy">' + memberOptions + "</select></label></div>" +
    '<p class="error" id="expenseError" role="alert"></p>' +
    '<div class="row"><button type="submit" class="btn primary">Save expense</button>' +
    '<button type="button" class="btn" id="btnCancelExpense" hidden>Cancel edit</button></div></form>' +
    "</section>" +
    '<section class="panel"><h2>Expenses</h2><div class="list">' +
    (trip.expenses.length ? trip.expenses.map(function (e) {
      return '<div class="list-item"><h4>' + esc(e.label) + "</h4><p>" + esc(e.category) + " · " +
        fmtINR(e.amount) + " · paid by " + esc(e.paidBy) + "</p>" +
        '<div class="row" style="margin-top:8px"><button type="button" class="btn mini" data-edit-exp="' + e.id +
        '">Edit</button><button type="button" class="btn mini danger" data-del-exp="' + e.id + '">Delete</button></div></div>';
    }).join("") : '<p class="muted">No expenses yet.</p>') +
    "</div><h3>Who paid what (equal split)</h3>" +
    "<table><thead><tr><th>Person</th><th>Paid</th><th>Share</th><th>Balance</th></tr></thead><tbody>" +
    balances.map(function (b) {
      return "<tr><td>" + esc(b.name) + "</td><td>" + fmtINR(b.paid) + "</td><td>" + fmtINR(b.share) +
        "</td><td>" + (b.balance >= 0 ? "gets back " : "owes ") + fmtINR(Math.abs(b.balance)) + "</td></tr>";
    }).join("") + "</tbody></table>" +
    "<h3>Settlement — who pays whom</h3>" +
    (settlement.length ? "<table><thead><tr><th>From</th><th>To</th><th>Amount</th></tr></thead><tbody>" +
      settlement.map(function (s) {
        return "<tr><td>" + esc(s.from) + "</td><td>" + esc(s.to) + "</td><td>" + fmtINR(s.amount) + "</td></tr>";
      }).join("") + "</tbody></table>"
      : '<p class="muted">All settled — nobody owes anybody.</p>') +
    '<p class="muted small">Equal split among all travellers. This is a calculation only; settle payments yourselves.</p>' +
    "</section></div>";
  $("expenseForm").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var label = $("fExpLabel").value.trim();
    var amount = parseFloat($("fExpAmount").value);
    if (label.length < 2) { $("expenseError").textContent = "Expense label must be at least 2 characters."; return; }
    if (isNaN(amount) || amount <= 0) { $("expenseError").textContent = "Amount must be more than INR 0."; return; }
    var data = { label: label, category: $("fExpCat").value, amount: amount, paidBy: $("fExpPaidBy").value };
    if (editingExpenseId) {
      var target = trip.expenses.filter(function (e) { return e.id === editingExpenseId; })[0];
      if (target) Object.assign(target, data);
      editingExpenseId = null;
    } else {
      trip.expenses.push(Object.assign({ id: uid() }, data));
    }
    saveState(); renderTrips();
  });
  $("btnCancelExpense").addEventListener("click", function () { editingExpenseId = null; renderBudget(); });
}

/* ---------- packing ---------- */
function renderPacking() {
  var trip = selectedTrip();
  var area = $("packingArea");
  if (!trip) {
    area.innerHTML = "<div class='panel'><h2>Packing checklist</h2><p class='muted'>Create a trip first, then build its packing list here.</p></div>";
    return;
  }
  var done = trip.packing.filter(function (p) { return p.done; }).length;
  var pct = trip.packing.length ? Math.round((done / trip.packing.length) * 100) : 0;
  area.innerHTML =
    '<div class="split"><section class="panel">' +
    "<h2>" + esc(trip.name) + " — packing</h2>" +
    '<div class="progress"><div class="progress-fill" style="width:' + pct + '%"></div></div>' +
    '<p class="muted">' + done + " of " + trip.packing.length + " items packed (" + pct + "%).</p>" +
    "<h3>Add a template</h3><div class='row'>" +
    Object.keys(PACKING_TEMPLATES).map(function (name) {
      return '<button type="button" class="btn mini" data-template="' + esc(name) + '">Add ' + esc(name) + "</button>";
    }).join("") + "</div>" +
    '<form id="packForm" class="row" style="margin-top:16px">' +
    '<input id="fPackLabel" type="text" maxlength="70" placeholder="Add item, e.g. Camera" style="flex:1">' +
    '<button type="submit" class="btn primary">Add item</button></form>' +
    '<p class="error" id="packError" role="alert"></p>' +
    '<div class="row"><button type="button" class="btn" id="btnUnpackAll">Untick all</button>' +
    '<button type="button" class="btn danger" id="btnClearPacked">Remove ticked items</button></div>' +
    '</section><section class="panel"><h2>Checklist</h2><div class="list" id="packList">' +
    (trip.packing.length ? trip.packing.map(function (p) {
      return '<div class="pack-item' + (p.done ? " done" : "") + '">' +
        '<input type="checkbox" data-pack-done="' + p.id + '"' + (p.done ? " checked" : "") +
        ' aria-label="Packed"><span>' + esc(p.label) + "</span>" +
        '<button type="button" class="btn mini danger" data-del-pack="' + p.id + '">Delete</button></div>';
    }).join("") : '<p class="muted">List is empty. Add a template or your own items.</p>') +
    "</div></section></div>";
  $("packForm").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var label = $("fPackLabel").value.trim();
    if (label.length < 2) { $("packError").textContent = "Item name must be at least 2 characters."; return; }
    if (trip.packing.some(function (p) { return p.label.toLowerCase() === label.toLowerCase(); })) {
      $("packError").textContent = "That item is already on the list."; return;
    }
    trip.packing.push({ id: uid(), label: label, done: false });
    saveState(); renderPacking();
  });
  $("btnUnpackAll").addEventListener("click", function () {
    trip.packing.forEach(function (p) { p.done = false; });
    saveState(); renderPacking();
  });
  $("btnClearPacked").addEventListener("click", function () {
    trip.packing = trip.packing.filter(function (p) { return !p.done; });
    saveState(); renderPacking();
  });
  area.querySelectorAll("[data-template]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var items = PACKING_TEMPLATES[btn.getAttribute("data-template")] || [];
      items.forEach(function (label) {
        if (!trip.packing.some(function (p) { return p.label.toLowerCase() === label.toLowerCase(); })) {
          trip.packing.push({ id: uid(), label: label, done: false });
        }
      });
      saveState(); renderPacking();
    });
  });
  var packList = $("packList");
  if (packList) {
    packList.addEventListener("click", function (ev) {
      var del = ev.target.getAttribute("data-del-pack");
      if (del) {
        trip.packing = trip.packing.filter(function (p) { return p.id !== del; });
        saveState(); renderPacking();
      }
    });
    packList.addEventListener("change", function (ev) {
      var id = ev.target.getAttribute("data-pack-done");
      if (id) {
        var item = trip.packing.filter(function (p) { return p.id === id; })[0];
        if (item) { item.done = ev.target.checked; saveState(); renderPacking(); }
      }
    });
  }
}

/* ---------- tabs ---------- */
function switchTab(name) {
  document.querySelectorAll(".tab").forEach(function (t) {
    t.classList.toggle("active", t.getAttribute("data-tab") === name);
  });
  document.querySelectorAll(".tabpage").forEach(function (p) {
    p.classList.toggle("active", p.id === "tab-" + name);
  });
}

/* ---------- events ---------- */
function init() {
  state = loadState();
  saveState();
  document.querySelectorAll(".tab").forEach(function (t) {
    t.addEventListener("click", function () { switchTab(t.getAttribute("data-tab")); });
  });
  ["destSearch", "destRegion", "destBudget", "destSort", "destWishOnly"].forEach(function (id) {
    $(id).addEventListener("input", renderDestinations);
    $(id).addEventListener("change", renderDestinations);
  });
  $("btnToggleDestForm").addEventListener("click", function () {
    editingDestId = null;
    $("destForm").reset();
    $("destFormTitle").textContent = "Add custom destination";
    $("destError").textContent = "";
    $("destForm").hidden = !$("destForm").hidden;
  });
  $("btnCancelDest").addEventListener("click", function () { $("destForm").hidden = true; editingDestId = null; });
  $("destForm").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var name = $("fDestName").value.trim();
    var stateName = $("fDestState").value.trim();
    var budget = parseFloat($("fDestBudget").value);
    var score = parseFloat($("fDestScore").value);
    if (name.length < 2) { $("destError").textContent = "Place name must be at least 2 characters."; return; }
    if (!stateName) { $("destError").textContent = "Enter the state."; return; }
    if (isNaN(budget) || budget < 200 || budget > 100000) { $("destError").textContent = "Daily budget must be between INR 200 and INR 1,00,000."; return; }
    if ($("fDestScore").value && (isNaN(score) || score < 0 || score > 10)) { $("destError").textContent = "Score must be between 0 and 10."; return; }
    var dup = state.destinations.some(function (x) {
      return x.name.toLowerCase() === name.toLowerCase() && x.id !== editingDestId;
    });
    if (dup) { $("destError").textContent = "A destination with this name already exists."; return; }
    var data = { name: name, state: stateName, region: $("fDestRegion").value,
      months: $("fDestMonths").value.trim(), dailyBudget: budget,
      score: isNaN(score) ? 0 : score, tags: $("fDestTags").value.trim(), desc: $("fDestDesc").value.trim() };
    if (editingDestId) {
      var target = destById(editingDestId);
      if (target) Object.assign(target, data);
    } else {
      state.destinations.push(Object.assign({ id: uid(), custom: true, wishlist: false }, data));
    }
    editingDestId = null;
    $("destForm").hidden = true;
    saveState(); renderDestinations();
  });
  $("destGrid").addEventListener("click", function (ev) {
    var wish = ev.target.getAttribute("data-wish");
    var planHere = ev.target.getAttribute("data-plan-here");
    var edit = ev.target.getAttribute("data-edit-dest");
    var del = ev.target.getAttribute("data-del-dest");
    if (wish) {
      var x1 = destById(wish);
      if (x1) { x1.wishlist = !x1.wishlist; saveState(); renderDestinations(); }
    } else if (planHere) {
      var x2 = destById(planHere);
      if (!x2) return;
      switchTab("trips");
      editingTripId = null;
      $("tripFormTitle").textContent = "Plan a new trip";
      $("btnSaveTrip").textContent = "Create trip";
      $("btnCancelTrip").hidden = true;
      $("fTripName").value = x2.name + " Trip";
      $("fTripDest").value = x2.name;
      $("fTripBudget").value = x2.dailyBudget * 3;
      $("fTripName").focus();
    } else if (edit) {
      var x3 = destById(edit);
      if (!x3) return;
      editingDestId = edit;
      $("fDestName").value = x3.name; $("fDestState").value = x3.state; $("fDestRegion").value = x3.region;
      $("fDestMonths").value = x3.months; $("fDestBudget").value = x3.dailyBudget; $("fDestScore").value = x3.score;
      $("fDestTags").value = x3.tags; $("fDestDesc").value = x3.desc;
      $("destFormTitle").textContent = "Edit destination";
      $("destError").textContent = "";
      $("destForm").hidden = false;
    } else if (del) {
      state.destinations = state.destinations.filter(function (x) { return x.id !== del; });
      saveState(); renderDestinations();
    }
  });

  $("tripForm").addEventListener("submit", function (ev) {
    ev.preventDefault();
    var name = $("fTripName").value.trim();
    var destination = $("fTripDest").value.trim();
    var start = $("fTripStart").value, end = $("fTripEnd").value;
    var budget = parseFloat($("fTripBudget").value);
    var members = parseMembers($("fTripMembers").value);
    if (name.length < 2) { $("tripError").textContent = "Trip name must be at least 2 characters."; return; }
    if (!destination) { $("tripError").textContent = "Enter the destination."; return; }
    if (!parseDate(start) || !parseDate(end)) { $("tripError").textContent = "Pick valid start and end dates."; return; }
    if (end < start) { $("tripError").textContent = "End date cannot be before the start date."; return; }
    if (tripDays(start, end) > 60) { $("tripError").textContent = "Trips longer than 60 days are not supported here."; return; }
    if (isNaN(budget) || budget < 100) { $("tripError").textContent = "Budget must be at least INR 100."; return; }
    if (!members.length) { $("tripError").textContent = "Add at least one traveller name."; return; }
    $("tripError").textContent = "";
    if (editingTripId) {
      var target = state.trips.filter(function (t) { return t.id === editingTripId; })[0];
      if (target) {
        Object.assign(target, { name: name, destination: destination, start: start, end: end, budget: budget, members: members });
        var days = tripDays(start, end);
        target.itinerary = target.itinerary.filter(function (i) { return i.day <= days; });
      }
      editingTripId = null;
    } else {
      var trip = { id: uid(), name: name, destination: destination, start: start, end: end,
        budget: budget, members: members, itinerary: [], expenses: [],
        packing: PACKING_TEMPLATES.Essentials.map(function (label) { return { id: uid(), label: label, done: false }; }) };
      state.trips.push(trip);
      state.selectedTripId = trip.id;
    }
    $("tripForm").reset();
    $("tripFormTitle").textContent = "Plan a new trip";
    $("btnSaveTrip").textContent = "Create trip";
    $("btnCancelTrip").hidden = true;
    saveState(); renderTrips();
  });
  $("btnCancelTrip").addEventListener("click", function () {
    editingTripId = null;
    $("tripForm").reset();
    $("tripFormTitle").textContent = "Plan a new trip";
    $("btnSaveTrip").textContent = "Create trip";
    $("btnCancelTrip").hidden = true;
  });
  $("tab-trips").addEventListener("click", function (ev) {
    var open = ev.target.getAttribute("data-open-trip");
    var editTrip = ev.target.getAttribute("data-edit-trip");
    var delTrip = ev.target.getAttribute("data-del-trip");
    var editItin = ev.target.getAttribute("data-edit-itin");
    var delItin = ev.target.getAttribute("data-del-itin");
    var trip = selectedTrip();
    if (open) {
      state.selectedTripId = open;
      editingItinId = null; editingExpenseId = null;
      saveState(); renderTrips();
    } else if (editTrip) {
      var t = state.trips.filter(function (x) { return x.id === editTrip; })[0];
      if (!t) return;
      editingTripId = editTrip;
      $("fTripName").value = t.name; $("fTripDest").value = t.destination;
      $("fTripStart").value = t.start; $("fTripEnd").value = t.end;
      $("fTripBudget").value = t.budget; $("fTripMembers").value = t.members.join(", ");
      $("tripFormTitle").textContent = "Edit trip";
      $("btnSaveTrip").textContent = "Save changes";
      $("btnCancelTrip").hidden = false;
    } else if (delTrip) {
      state.trips = state.trips.filter(function (x) { return x.id !== delTrip; });
      if (state.selectedTripId === delTrip) {
        state.selectedTripId = state.trips.length ? state.trips[0].id : null;
      }
      saveState(); renderTrips();
    } else if (editItin && trip) {
      var item = trip.itinerary.filter(function (i) { return i.id === editItin; })[0];
      if (!item) return;
      editingItinId = editItin;
      $("fItinDay").value = item.day; $("fItinTime").value = item.time || "";
      $("fItinTitle").value = item.title; $("fItinPlace").value = item.place || "";
      $("fItinCost").value = item.cost || 0; $("fItinNotes").value = item.notes || "";
      $("itinFormTitle").textContent = "Edit itinerary item";
      $("btnCancelItin").hidden = false;
    } else if (delItin && trip) {
      trip.itinerary = trip.itinerary.filter(function (i) { return i.id !== delItin; });
      saveState(); renderTrips();
    }
  });
  $("budgetArea").addEventListener("click", function (ev) {
    var editExp = ev.target.getAttribute("data-edit-exp");
    var delExp = ev.target.getAttribute("data-del-exp");
    var trip = selectedTrip();
    if (!trip) return;
    if (editExp) {
      var e = trip.expenses.filter(function (x) { return x.id === editExp; })[0];
      if (!e) return;
      editingExpenseId = editExp;
      $("fExpLabel").value = e.label; $("fExpCat").value = e.category;
      $("fExpAmount").value = e.amount; $("fExpPaidBy").value = e.paidBy;
      $("expenseFormTitle").textContent = "Edit expense";
      $("btnCancelExpense").hidden = false;
    } else if (delExp) {
      trip.expenses = trip.expenses.filter(function (x) { return x.id !== delExp; });
      saveState(); renderTrips();
    }
  });

  renderDestinations();
  renderTrips();
}

document.addEventListener("DOMContentLoaded", init);

/* exposed for automated checks */
window.TravelApp = {
  fmtINR: fmtINR, tripDays: tripDays, parseMembers: parseMembers,
  expenseTotal: expenseTotal, categoryTotals: categoryTotals,
  computeBalances: computeBalances, computeSettlement: computeSettlement,
  itineraryDayTotals: itineraryDayTotals,
  getState: function () { return state; }
};
