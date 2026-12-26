const KEY = "training-log:v1";
const view = document.getElementById("view");

// Three flat tables. activityTags is the many-to-many link.
const blank = () => ({ activities: [], tags: [], activityTags: [] });
const valid = d => d && ["activities", "tags", "activityTags"].every(k => Array.isArray(d[k]));
let db = blank(), locked = false;
try {
  const raw = localStorage.getItem(KEY);
  if (raw) { const d = JSON.parse(raw); if (valid(d)) db = d; else locked = true; }
} catch (e) { locked = true; }

function save() {
  if (locked) { alert("Your saved data could not be read, so nothing will be overwritten."); return false; }
  try { localStorage.setItem(KEY, JSON.stringify(db)); return true; }
  catch (e) { alert("Could not save on this phone."); return false; }
}

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const tagsOf = id => db.activityTags.filter(l => l.activityId === id)
  .map(l => db.tags.find(t => t.id === l.tagId)).filter(Boolean)
  .sort((a, b) => a.name.localeCompare(b.name));
const sortedTags = () => [...db.tags].sort((a, b) => a.name.localeCompare(b.name));

function el(tag, props = {}, ...kids) {
  const n = Object.assign(document.createElement(tag), props);
  n.append(...kids.filter(k => k != null && k !== false));
  return n;
}
const field = (label, input) => el("label", { className: "field" }, label, input);
const input = (name, type, value = "", extra = {}) => el("input", { name, type, ...extra, value });
const select = (name, options, value) => {
  const s = el("select", { name }, ...options.map(o => el("option", { value: o }, o)));
  s.value = value || options[0];
  return s;
};

function findOrAddTag(name) {
  name = name.trim();
  if (!name) return null;
  let t = db.tags.find(x => x.name.toLowerCase() === name.toLowerCase());
  if (!t) db.tags.push(t = { id: uid(), name });
  return t;
}

function clock(sec) {
  const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60;
  return (h ? h + "h " : "") + m + "m" + (s ? " " + s + "s" : "");
}

let tab = "log";
function show(name) {
  tab = name;
  document.querySelectorAll("nav button").forEach(b =>
    b.setAttribute("aria-current", b.dataset.tab === name ? "page" : "false"));
  view.replaceChildren();
  ({ log: renderLog, tags: renderTags, graph: renderGraph, data: renderData })[name]();
  scrollTo(0, 0);
}

function renderLog() {
  view.append(el("h1", {}, "Activity log"),
    el("button", { className: "primary", onclick: () => renderForm() }, "New activity"));
  if (locked) view.append(el("p", {}, "Your saved data could not be read. It has been left untouched."));
  const list = [...db.activities].sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
  if (!list.length) view.append(el("p", { className: "empty" }, "No activities yet. Tap New activity to add your first."));
  let month = "";
  for (const a of list) {
    const d = new Date(a.date + "T00:00");
    const m = d.toLocaleDateString("en-US", { month: "long", year: "numeric" });
    if (m !== month) view.append(el("h2", {}, month = m));
    const stats = [clock(a.duration),
      a.distance > 0 && a.distance + " " + a.distanceUnit,
      a.distance2 > 0 && a.distance2 + " " + a.distance2Unit,
      a.elevation > 0 && a.elevation + " " + a.elevationUnit + " gain"].filter(Boolean).join(" · ");
    const chipsBox = el("span", { className: "chips" });
    const drawChips = () => chipsBox.replaceChildren(...tagsOf(a.id).map(x => el("span", { className: "chip" }, x.name)));
    drawChips();
    const card = el("button", { className: "card", onclick: () => renderForm(a) },
      el("b", {}, a.name),
      el("span", { className: "meta" }, d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }) + (a.time ? ", " + a.time : "")),
      el("span", { className: "meta" }, stats),
      a.description ? el("span", { className: "note" }, a.description) : null, chipsBox);
    const on = new Set(tagsOf(a.id).map(x => x.id));
    const menu = tagMenu("Tags", on, (id, checked) => {
      db.activityTags = db.activityTags.filter(l => !(l.activityId === a.id && l.tagId === id));
      if (checked) db.activityTags.push({ activityId: a.id, tagId: id });
      save(); drawChips();
    });
    view.append(el("div", { className: "entry" }, card, menu));
  }
}

// Dropdown of every tag, each with a checkbox
function tagMenu(label, chosen, onToggle) {
  const items = sortedTags().map(t => el("label", {},
    el("input", { type: "checkbox", checked: chosen.has(t.id), onchange: e => onToggle(t.id, e.target.checked) }), t.name));
  if (!items.length) items.push(el("p", {}, "Create tags in the Tags section first."));
  const box = el("details", {}, el("summary", {}, label), el("div", { className: "menu" }, ...items));
  box.addEventListener("toggle", () => {
    if (box.open) document.querySelectorAll("details[open]").forEach(o => { if (o !== box) o.open = false; });
  });
  return box;
}

function renderForm(a) {
  view.replaceChildren();
  scrollTo(0, 0);
  const now = new Date(), p = n => String(n).padStart(2, "0");
  const today = now.getFullYear() + "-" + p(now.getMonth() + 1) + "-" + p(now.getDate());
  const chosen = new Set(a ? tagsOf(a.id).map(t => t.id) : []);
  const chips = el("div", { className: "chips" });
  const chip = t => chips.append(el("label", { className: "chip" },
    input("tag", "checkbox", t.id, { checked: chosen.has(t.id) }), t.name));
  sortedTags().forEach(chip);

  const newTag = input("newTag", "text", "", { placeholder: "New tag, e.g. Sport - Run" });
  const addTag = () => {
    const before = db.tags.length, t = findOrAddTag(newTag.value);
    if (!t) return;
    chosen.add(t.id);
    if (db.tags.length > before) { save(); chip(t); }
    chips.querySelector(`input[value="${t.id}"]`).checked = true;
    newTag.value = "";
  };
  newTag.onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); addTag(); } };

  const num = (name, v) => input(name, "number", v ?? 0, { min: 0, step: "any", inputMode: "decimal" });
  const part = (name, v, max) => input(name, "number", v || "", { min: 0, max, step: 1, inputMode: "numeric", placeholder: "0" });
  const d = a ? a.duration : 0;
  const measure = (label, name, units) => el("div", { className: "row" },
    field(label, num(name, a?.[name])),
    el("label", { className: "field narrow" }, "Unit", select(name + "Unit", units, a?.[name + "Unit"])));

  const form = el("form", {},
    el("div", { className: "row" },
      field("Date", input("date", "date", a ? a.date : today, { required: true })),
      field("Start time", input("time", "time", a ? a.time : p(now.getHours()) + ":" + p(now.getMinutes()), { required: true }))),
    field("Activity name", input("name", "text", a ? a.name : "", { required: true })),
    field("Description (notes)", el("textarea", { name: "description", rows: 3, value: a?.description || "" })),
    el("h2", {}, "Duration"),
    el("div", { className: "row" },
      field("Hours", part("h", Math.floor(d / 3600))),
      field("Minutes", part("m", Math.floor(d % 3600 / 60), 59)),
      field("Seconds", part("s", d % 60, 59))),
    el("h2", {}, "Optional"),
    measure("Distance", "distance", ["mi", "km"]),
    measure("Distance 2 (pool, gym)", "distance2", ["yd", "m"]),
    measure("Elevation gain", "elevation", ["ft", "m"]),
    el("h2", {}, "Tags"), chips,
    el("div", { className: "row", style: "margin-top:8px" }, newTag,
      el("button", { type: "button", className: "narrow", onclick: addTag }, "Add")),
    el("button", { className: "primary", style: "margin-top:16px" }, "Save activity"),
    el("div", { className: "row", style: "margin-top:8px" },
      el("button", { type: "button", onclick: () => show("log") }, "Cancel"),
      a && el("button", { type: "button", className: "danger", onclick: () => {
        if (!confirm("Delete this activity?")) return;
        db.activities = db.activities.filter(x => x.id !== a.id);
        db.activityTags = db.activityTags.filter(l => l.activityId !== a.id);
        save(); show("log");
      } }, "Delete")));

  form.onsubmit = e => {
    e.preventDefault();
    addTag(); // keep a tag that was typed but not yet added
    const f = form.elements;
    const duration = Number(f.h.value) * 3600 + Number(f.m.value) * 60 + Number(f.s.value);
    if (!duration) return alert("Enter a duration.");
    const opt = n => Number(f[n].value) || 0; // blank means zero
    const rec = { id: a ? a.id : uid(), date: f.date.value, time: f.time.value,
      name: form.querySelector("input[name=name]").value.trim(),
      description: f.description.value.trim(), duration,
      distance: opt("distance"), distanceUnit: f.distanceUnit.value,
      distance2: opt("distance2"), distance2Unit: f.distance2Unit.value,
      elevation: opt("elevation"), elevationUnit: f.elevationUnit.value };
    if (!rec.name) return alert("Enter a name.");
    db.activities = db.activities.filter(x => x.id !== rec.id).concat(rec);
    db.activityTags = db.activityTags.filter(l => l.activityId !== rec.id).concat(
      [...chips.querySelectorAll("input:checked")].map(c => ({ activityId: rec.id, tagId: c.value })));
    if (save()) { navigator.storage?.persist?.(); show("log"); }
  };
  view.append(el("h1", {}, a ? "Edit activity" : "New activity"), form);
}

function renderTags() {
  const name = input("t", "text", "", { placeholder: "New tag, e.g. Training block - IM 70.3" });
  const form = el("form", { className: "row" }, name, el("button", { className: "narrow" }, "Add"));
  form.onsubmit = e => { e.preventDefault(); if (findOrAddTag(name.value)) { save(); show("tags"); } };
  view.append(el("h1", {}, "Tags"), form);
  if (!db.tags.length) view.append(el("p", { className: "empty" }, "No tags yet."));
  for (const t of sortedTags()) {
    const count = db.activityTags.filter(l => l.tagId === t.id).length;
    view.append(el("div", { className: "row" },
      el("div", { style: "overflow-wrap:anywhere" }, el("b", {}, t.name),
        el("span", { className: "meta" }, count + (count === 1 ? " activity" : " activities"))),
      el("button", { className: "narrow", onclick: () => {
        const n = prompt("Rename tag", t.name)?.trim();
        if (!n) return;
        if (db.tags.some(x => x !== t && x.name.toLowerCase() === n.toLowerCase())) return alert("That tag already exists.");
        t.name = n; save(); show("tags");
      } }, "Rename"),
      el("button", { className: "narrow danger", onclick: () => {
        if (!confirm(`Delete tag "${t.name}"? Activities are kept.`)) return;
        db.tags = db.tags.filter(x => x.id !== t.id);
        db.activityTags = db.activityTags.filter(l => l.tagId !== t.id);
        save(); show("tags");
      } }, "Delete")));
  }
}

// ---- Data: CSV bulk upload and backup ----
const COLS = ["date", "time", "name", "description", "duration", "distance", "distance_unit",
  "distance2", "distance2_unit", "elevation", "elevation_unit", "tags"];
const SAMPLE = "Sample data";

function parseCSV(text) {
  const rows = [[]];
  let cell = "", quoted = false;
  text = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (c === '"' && !cell) quoted = true;
    else if (c === ",") { rows.at(-1).push(cell); cell = ""; }
    else if (c === "\n") { rows.at(-1).push(cell); cell = ""; rows.push([]); }
    else if (c !== "\r") cell += c;
  }
  rows.at(-1).push(cell);
  return rows.filter(r => r.some(v => v.trim()));
}

function readRow(r) {
  const bad = why => { throw new Error(why); };
  const p = n => String(n).padStart(2, "0");
  let m, y, mo, day;
  if ((m = r.date.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) [, y, mo, day] = m;
  else if ((m = r.date.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/))) [, mo, day, y] = m;
  else bad("date should look like 2026-12-26 or 12/26/2026");
  const check = new Date(+y, mo - 1, +day);
  if (check.getMonth() !== mo - 1 || check.getDate() !== +day) bad("that date does not exist");

  m = r.time.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*([ap]m)?$/i) || bad("time should look like 07:30 or 7:30 AM");
  let hour = +m[1];
  if (m[3]) { if (hour < 1 || hour > 12) bad("check the time"); hour = hour % 12 + (/p/i.test(m[3]) ? 12 : 0); }
  if (hour > 23 || +m[2] > 59) bad("check the time");
  const time = p(hour) + ":" + m[2];

  if (!r.name) bad("name is missing");
  const parts = r.duration.split(":").map(Number);
  if (!r.duration || parts.length > 3 || parts.some(n => !(n >= 0))) bad("duration should be h:mm:ss, or minutes");
  const duration = Math.round(parts.length === 1 ? parts[0] * 60
    : parts.length === 2 ? parts[0] * 60 + parts[1] : parts[0] * 3600 + parts[1] * 60 + parts[2]);
  if (!duration) bad("duration is zero");

  const num = key => { const n = Number((r[key] || "0").replace(/,/g, "")); return n >= 0 && isFinite(n) ? n : bad(key + " should be a number"); };
  const unit = (key, options) => {
    const u = (r[key] || options[0]).toLowerCase();
    return options.includes(u) ? u : bad(key + " should be " + options.join(" or "));
  };
  return {
    activity: { id: uid(), date: y + "-" + p(mo) + "-" + p(day), time, name: r.name, description: r.description, duration,
      distance: num("distance"), distanceUnit: unit("distance_unit", ["mi", "km"]),
      distance2: num("distance2"), distance2Unit: unit("distance2_unit", ["yd", "m"]),
      elevation: num("elevation"), elevationUnit: unit("elevation_unit", ["ft", "m"]) },
    tags: r.tags.split(";").map(s => s.trim()).filter(Boolean)
  };
}

// Adds rows to what is already there. Any bad row stops the whole import.
function importCSV(text) {
  const [head = [], ...rows] = parseCSV(text);
  const names = head.map(h => h.trim().toLowerCase());
  const missing = ["date", "time", "name", "duration"].filter(c => !names.includes(c));
  if (missing.length) return alert("Nothing imported. Missing columns: " + missing.join(", "));
  const read = [], errors = [];
  rows.forEach((cells, i) => {
    const r = Object.fromEntries(COLS.map(c => [c, (cells[names.indexOf(c)] ?? "").trim()]));
    try { read.push(readRow(r)); } catch (e) { errors.push("Row " + (i + 2) + ": " + e.message); }
  });
  if (errors.length) return alert("Nothing imported.\n" + errors.slice(0, 5).join("\n"));
  const same = a => [a.date, a.time, a.name].join("|").toLowerCase();
  const seen = new Set(db.activities.map(same));
  const fresh = read.filter(x => !seen.has(same(x.activity)) && seen.add(same(x.activity)));
  const skipped = read.length - fresh.length;
  if (!fresh.length) return alert(`Nothing to add. ${skipped} activities are already in the app.`);
  if (!confirm(`Add ${fresh.length} activities? ${skipped} duplicates will be skipped.`)) return;
  const before = JSON.stringify(db);
  for (const { activity, tags } of fresh) {
    db.activities.push(activity);
    for (const tagId of new Set(tags.map(n => findOrAddTag(n).id))) db.activityTags.push({ activityId: activity.id, tagId });
  }
  if (save()) show("log"); else db = JSON.parse(before);
}

function toCSV() {
  const q = v => /[",\r\n]/.test(v) ? '"' + String(v).replace(/"/g, '""') + '"' : v;
  const rows = db.activities.map(a => [a.date, a.time, a.name, a.description || "",
    [Math.floor(a.duration / 3600), Math.floor(a.duration % 3600 / 60), a.duration % 60].map(n => String(n).padStart(2, "0")).join(":"),
    a.distance || 0, a.distanceUnit, a.distance2 || 0, a.distance2Unit, a.elevation || 0, a.elevationUnit,
    tagsOf(a.id).map(t => t.name).join("; ")]);
  return [COLS, ...rows].map(r => r.map(q).join(",")).join("\n");
}

function download(name, type, text) {
  const link = el("a", { download: name, href: URL.createObjectURL(new Blob([text], { type })) });
  document.body.append(link); link.click(); link.remove();
}

function picker(accept, use) {
  const file = input("file", "file", "", { accept, hidden: true });
  file.onchange = async () => { if (file.files[0]) await use(await file.files[0].text()); file.value = ""; };
  return file;
}

function renderData() {
  const csv = picker(".csv,text/csv,text/comma-separated-values", importCSV);
  const json = picker(".json,application/json", text => {
    try {
      const d = JSON.parse(text);
      if (!valid(d)) throw 0;
      if (!confirm(`Replace everything with this backup (${d.activities.length} activities)?`)) return;
      db = d; locked = false; save(); show("log");
    } catch (e) { alert("That is not a spec-training-log backup."); }
  });
  const sample = db.tags.find(t => t.name === SAMPLE);
  const sampleIds = new Set(sample ? db.activityTags.filter(l => l.tagId === sample.id).map(l => l.activityId) : []);
  view.append(el("h1", {}, "Data"),
    el("p", {}, db.activities.length + " activities saved on this phone."),
    el("h2", {}, "Bulk upload (adds to your data)"),
    el("div", { className: "row" },
      el("button", { onclick: () => csv.click() }, "Upload CSV"),
      el("button", { onclick: () => download("spec-training-log.csv", "text/csv", toCSV()) }, "Download CSV")), csv,
    el("h2", {}, "Backup (restore replaces your data)"),
    el("div", { className: "row" },
      el("button", { onclick: () => download("spec-training-log-backup.json", "application/json", JSON.stringify(db, null, 1)) }, "Download backup"),
      el("button", { onclick: () => json.click() }, "Restore")), json,
    sample && el("button", { className: "danger", style: "width:100%;margin-top:16px", onclick: () => {
      if (!confirm(`Delete ${sampleIds.size} activities tagged "${SAMPLE}"? Your other activities stay.`)) return;
      db.activities = db.activities.filter(a => !sampleIds.has(a.id));
      db.activityTags = db.activityTags.filter(l => !sampleIds.has(l.activityId) && l.tagId !== sample.id);
      // drop tags that only the samples used
      db.tags = db.tags.filter(t => t.id !== sample.id && (!t.name.startsWith("Sample") || db.activityTags.some(l => l.tagId === t.id)));
      save(); show("data");
    } }, "Remove sample data"));
}

// ---- Graph ----
const view_ = { period: "week", metric: "count", unit: "mi", match: "any", tags: new Set(), span: { day: 7, week: 12, month: 12 } };
const LIMITS = { day: [7, 14], week: [3, 12], month: [3, 12] };
const METERS = { mi: 1609.344, km: 1000, yd: 0.9144, m: 1 };
const iso = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
function startOf(date, period) {
  const d = new Date(date + "T00:00");
  if (period === "month") d.setDate(1);
  else if (period === "week") d.setDate(d.getDate() - (d.getDay() + 6) % 7); // weeks start Monday
  return d;
}
function valueOf(a) {
  if (view_.metric === "count") return 1;
  if (view_.metric === "time") return a.duration / 3600;
  return ((a.distance || 0) * METERS[a.distanceUnit] + (a.distance2 || 0) * METERS[a.distance2Unit]) / METERS[view_.unit];
}
function format(v) {
  if (view_.metric === "count") return v + (v === 1 ? " activity" : " activities");
  if (view_.metric === "time") return clock(Math.round(v * 3600));
  return (+v.toFixed(2)).toLocaleString("en-US") + " " + view_.unit;
}
function matches(a) {
  if (!view_.tags.size) return true;
  const has = new Set(db.activityTags.filter(l => l.activityId === a.id).map(l => l.tagId));
  const wanted = [...view_.tags];
  return view_.match === "all" ? wanted.every(id => has.has(id)) : wanted.some(id => has.has(id));
}
function buckets() {
  const period = view_.period, count = view_.span[period], list = [];
  const end = startOf(iso(new Date()), period);
  // Days run up to this week's Sunday, so 7 or 14 days always start on a Monday
  if (period === "day") end.setDate(end.getDate() + (7 - end.getDay()) % 7);
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(end);
    if (period === "month") d.setMonth(d.getMonth() - i);
    else d.setDate(d.getDate() - i * (period === "week" ? 7 : 1));
    list.push({ start: d, key: iso(d), total: 0 });
  }
  for (const a of db.activities.filter(matches)) {
    const b = list.find(x => x.key === iso(startOf(a.date, period)));
    if (b) b.total += valueOf(a);
  }
  return list;
}

function renderGraph() {
  for (const id of view_.tags) if (!db.tags.some(t => t.id === id)) view_.tags.delete(id);
  const result = el("div");
  const seg = (key, options) => {
    const row = el("div", { className: "seg" });
    for (const [value, label] of options) row.append(el("button", { type: "button", ariaPressed: String(view_[key] === value),
      onclick: () => { view_[key] = value; show("graph"); } }, label));
    return row;
  };
  const stepper = () => {
    const p = view_.period, [min, max] = LIMITS[p], n = view_.span[p];
    const step = (text, by, name) => el("button", { type: "button", ariaLabel: name, disabled: n + by < min || n + by > max,
      onclick: () => { view_.span[p] = n + by; show("graph"); } }, text);
    return el("div", { className: "stepper" }, step("\u2212", -1, "Show fewer"),
      el("span", {}, "Showing " + n + " " + p + "s"), step("+", 1, "Show more"));
  };
  const label = () => view_.tags.size ? "Tags (" + view_.tags.size + " selected)" : "Tags (all activities)";
  const menu = tagMenu(label(), view_.tags, (id, checked) => {
    checked ? view_.tags.add(id) : view_.tags.delete(id);
    menu.querySelector("summary").textContent = label();
    draw();
  });
  menu.className = "filter";
  const draw = () => result.replaceChildren(...chart(buckets()));
  view.append(el("h1", {}, "Graph"), menu,
    seg("match", [["any", "Any checked tag"], ["all", "All checked tags"]]),
    seg("period", [["day", "By day"], ["week", "By week"], ["month", "By month"]]),
    stepper(),
    seg("metric", [["count", "Count"], ["time", "Time"], ["distance", "Distance"]]));
  const units = seg("unit", Object.keys(METERS).map(u => [u, u]));
  units.style.visibility = view_.metric === "distance" ? "visible" : "hidden";
  view.append(units);
  view.append(result);
  draw();
}

function chart(data) {
  const S = "http://www.w3.org/2000/svg";
  const node = (tag, attrs, text) => {
    const n = document.createElementNS(S, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (text != null) n.textContent = text;
    return n;
  };
  const max = Math.max(...data.map(b => b.total));
  const pow = 10 ** Math.floor(Math.log10(max || 1));
  let top = [1, 2, 4, 5, 10].map(m => m * pow).find(v => v >= max) || 1;
  if (view_.metric === "count") top = Math.max(2, Math.ceil(max / 2) * 2);
  const n = data.length, gap = 296 / (n - 1);
  const x = i => 18 + i * gap, y = v => 180 - v / top * 165;
  const svg = node("svg", { viewBox: "0 0 370 205", class: "chart", role: "img", "aria-label": "Totals for " + n + " " + view_.period + "s" });
  for (const v of [0, top / 2, top]) svg.append(
    node("line", { x1: 0, x2: 326, y1: y(v), y2: y(v), stroke: "var(--line)" }),
    node("text", { x: 332, y: y(v) + 4 }, +v.toFixed(2) + (view_.metric === "time" ? " h" : "")));
  // Days still to come have no point, unless something is already logged on them
  const today = iso(new Date());
  let last = n - 1;
  while (last > 0 && data[last].key > today && !data[last].total) last--;
  const points = data.slice(0, last + 1).map((b, i) => x(i) + "," + y(b.total)).join(" ");
  svg.append(node("polygon", { points: x(0) + ",180 " + points + " " + x(last) + ",180", fill: "var(--accent)", opacity: .25 }),
    node("polyline", { points, fill: "none", stroke: "var(--accent)", "stroke-width": 2.5 }));
  const name = b => view_.period === "day"
    ? b.start.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })
    : view_.period === "week"
    ? "Week of " + b.start.toLocaleDateString("en-US", { month: "short", day: "numeric" })
    : b.start.toLocaleDateString("en-US", { month: "long", year: "numeric" });
  const title = el("span", { className: "meta" }), total = el("span", { className: "total" });
  const marker = node("line", { y1: 10, y2: 180, stroke: "var(--fg)", "stroke-width": 1.5 });
  const pick = i => {
    title.textContent = name(data[i]); total.textContent = format(data[i].total);
    marker.setAttribute("x1", x(i)); marker.setAttribute("x2", x(i));
  };
  svg.append(marker);
  const every = view_.period === "day" ? 1 : Math.ceil(n / 5);
  data.forEach((b, i) => {
    if (i <= last) svg.append(node("circle", { cx: x(i), cy: y(b.total), r: 4, fill: "var(--card)", stroke: "var(--accent)", "stroke-width": 2.5 }));
    if ((n - 1 - i) % every === 0) {
      const day = view_.period === "day", weekend = day && b.start.getDay() % 6 === 0;
      svg.append(node("text", { x: x(i), y: 198, "text-anchor": "middle", style: (n > 10 && day ? "font-size:9.5px;" : "") + (weekend ? "fill:var(--accent);font-weight:800;text-decoration:underline" : "") },
        b.start.toLocaleDateString("en-US", day ? { weekday: "short" }
          : view_.period === "week" ? { month: "short", day: "numeric" } : { month: "short" })));
    }
    if (i > last) return;
    const hit = node("rect", { x: x(i) - gap / 2, y: 0, width: gap, height: 190, fill: "transparent", "data-i": i });
    hit.addEventListener("click", () => pick(i));
    svg.append(hit);
  });
  pick(last);
  return [title, total, svg];
}

document.querySelectorAll("nav button").forEach(b => b.onclick = () => show(b.dataset.tab));
show("log");
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");

// A tap outside an open dropdown closes it
document.addEventListener("click", e => {
  document.querySelectorAll("details[open]").forEach(d => { if (!d.contains(e.target)) d.open = false; });
});
