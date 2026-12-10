
const API = "api.php";
let state = { slots: [], active: [], history: [], rates: [], selectedSlot: null };

const $ = id => document.getElementById(id);
const money = n => "Rs " + Number(n || 0).toLocaleString("en-PK");
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({
  "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
}[c]));

async function request(action, data = null) {
  const options = data ? {
    method: "POST",
    headers: {"Content-Type":"application/json"},
    body: JSON.stringify({action, ...data})
  } : {};
  const response = await fetch(`${API}?action=${encodeURIComponent(action)}`, options);
  const result = await response.json();
  if (!response.ok || !result.success) throw new Error(result.message || "Request failed");
  return result.data;
}

function toast(message) {
  const t = $("toast");
  t.textContent = message;
  t.classList.add("show");
  clearTimeout(t._timer);
  t._timer = setTimeout(() => t.classList.remove("show"), 2600);
}

function formatTime(value) {
  if (!value) return "—";
  return new Date(value.replace(" ", "T")).toLocaleString("en-GB", {
    day:"2-digit", month:"short", hour:"2-digit", minute:"2-digit"
  });
}

function currentBill(record) {
  const start = new Date(String(record.entry_time).replace(" ", "T"));
  const hours = Math.max(1, Math.ceil((Date.now() - start.getTime()) / 3600000));
  const rate = Number(record.rate_per_hour || (record.vehicle_type === "Bike" ? 20 : 50));
  return {hours, amount: hours * rate};
}

async function loadDashboard() {
  try {
    const data = await request("dashboard");
    state = {...state, ...data};
    renderAll();
  } catch (e) {
    toast(e.message + " — check database setup");
  }
}

function renderAll() {
  const total = state.slots.length;
  const occupied = state.slots.filter(s => s.status === "Occupied").length;
  $("sTotal").textContent = total;
  $("sBusy").textContent = occupied;
  $("sFree").textContent = total - occupied;
  $("sEarn").textContent = money(state.earned_today || 0);

  $("lot").innerHTML = state.slots.map((s, i) => {
    const occupied = s.status === "Occupied";
    return `<button class="bay ${occupied ? "busy" : "free"} ${state.selectedSlot == s.slot_id ? "sel" : ""}"
      data-slot="${s.slot_id}" aria-label="Slot ${esc(s.slot_number)}">
      ${esc(s.slot_number)}<small>${occupied ? esc(s.vehicle_no) : "Free"}</small><span class="dot"></span>
    </button>`;
  }).join("");
  $("lot").querySelectorAll("[data-slot]").forEach(btn => {
    btn.addEventListener("click", () => pickSlot(Number(btn.dataset.slot)));
  });

  $("rows").innerHTML = state.recent.map(r => `<tr>
    <td><b>${esc(r.vehicle_no)}</b></td><td>${esc(r.customer_name)}</td>
    <td>${esc(r.vehicle_type)}</td><td>${esc(r.slot_number)}</td>
    <td>${formatTime(r.entry_time)}</td><td><span class="tag in">Parked</span></td>
  </tr>`).join("") || `<tr><td colspan="6">No recent activity.</td></tr>`;

  renderSlots();
  renderHistory();
  fillSlots();
  renderRevenue();
  renderERD();
  $("date").textContent = new Date().toLocaleDateString("en-GB", {
    weekday:"long", day:"numeric", month:"long", year:"numeric"
  });
  $("hello").textContent = (new Date().getHours() < 12 ? "Good morning" :
    new Date().getHours() < 17 ? "Good afternoon" : "Good evening") + ", Admin";
}

function pickSlot(id) {
  state.selectedSlot = id;
  const s = state.slots.find(x => Number(x.slot_id) === id);
  const d = $("detail");
  if (!s) return;
  if (s.status === "Occupied") {
    const r = state.active.find(x => Number(x.slot_id) === id);
    if (!r) { d.innerHTML = `<h2>Slot ${esc(s.slot_number)}</h2><p>Occupied</p>`; return; }
    const b = currentBill(r);
    d.innerHTML = `<h2>Slot ${esc(s.slot_number)}</h2><p>Currently occupied</p>
      <dl><dt>Vehicle</dt><dd>${esc(r.vehicle_no)}</dd>
      <dt>Owner</dt><dd>${esc(r.customer_name)}</dd><dt>Type</dt><dd>${esc(r.vehicle_type)}</dd>
      <dt>Entered</dt><dd>${formatTime(r.entry_time)}</dd><dt>Hours so far</dt><dd>${b.hours}</dd></dl>
      <div class="bill">${money(b.amount)}</div><p>Estimated bill if they leave now</p>
      <button class="pri" id="slotExit">Exit and collect payment</button>`;
    $("slotExit").onclick = () => exitVehicle(r.vehicle_no);
  } else {
    d.innerHTML = `<h2>Slot ${esc(s.slot_number)}</h2><p>Available for parking</p>
      <button class="pri" id="slotAssign">Assign vehicle</button>`;
    $("slotAssign").onclick = () => {
      location.hash = "#entry";
      $("fSlot").value = String(id);
    };
  }
  $("lot").querySelectorAll(".bay").forEach(b => b.classList.toggle("sel", Number(b.dataset.slot) === id));
}

function renderSlots() {
  $("slotRows").innerHTML = state.slots.map(s => {
    const r = state.active.find(x => Number(x.slot_id) === Number(s.slot_id));
    return `<tr><td><b>${esc(s.slot_number)}</b></td>
      <td><span class="tag ${r ? "in" : "out"}">${r ? "Occupied" : "Available"}</span></td>
      <td>${r ? esc(r.vehicle_no) : "—"}</td><td>${r ? esc(r.customer_name) : "—"}</td>
      <td>${r ? formatTime(r.entry_time) : "—"}</td></tr>`;
  }).join("");
}

function renderHistory() {
  const q = ($("hSearch")?.value || "").trim().toUpperCase();
  const rows = (state.history || []).filter(r =>
    !q || `${r.vehicle_no} ${r.customer_name}`.toUpperCase().includes(q)
  );
  $("hRows").innerHTML = rows.map(r => `<tr>
    <td><b>${esc(r.vehicle_no)}</b></td><td>${esc(r.customer_name)}</td>
    <td>${esc(r.vehicle_type)}</td><td>${esc(r.slot_number)}</td>
    <td>${formatTime(r.entry_time)}</td><td>${formatTime(r.exit_time)}</td>
    <td>${r.amount == null ? "—" : money(r.amount)}</td>
    <td><span class="tag ${r.status === "Parked" ? "in" : "out"}">${esc(r.status)}</span></td>
  </tr>`).join("") || `<tr><td colspan="8">No records match your search.</td></tr>`;
}

function fillSlots() {
  const free = state.slots.filter(s => s.status === "Available");
  $("fSlot").innerHTML = free.map(s => `<option value="${s.slot_id}">${esc(s.slot_number)}</option>`).join("");
  if (!free.length) $("fSlot").innerHTML = `<option value="">No free slots</option>`;
}

function renderRevenue() {
  const vals = state.weekly_revenue || [0,0,0,0,0,0,0];
  const names = ["Mon","Tue","Wed","Thu","Fri","Sat","Sun"];
  const max = Math.max(...vals, 1) * 1.15;
  $("bars").innerHTML = vals.map((v,i) => {
    const div = document.createElement("div");
    div.style.height = (v / max * 100) + "%";
    div.title = `${names[i]}: ${money(v)}`;
    if (i === ((new Date().getDay()+6)%7)) div.className = "today";
    div.innerHTML = v ? `<em>${v >= 1000 ? (v/1000).toFixed(1)+"k" : v}</em>` : "";
    return div.outerHTML;
  }).join("");
  $("weekNote").textContent = "Rupees collected per day · Week total " + money(vals.reduce((a,b)=>a+Number(b),0));
}

function renderERD() {
  const tables = [
    ["APP_USER","user_id|PK,name,username,password,role"],
    ["CUSTOMER","customer_id|PK,name,phone,email"],
    ["VEHICLE","vehicle_id|PK,customer_id|FK,vehicle_no,type,model"],
    ["PARKING_SLOT","slot_id|PK,slot_number,slot_type,floor,status"],
    ["RATE","rate_id|PK,vehicle_type,rate_per_hour"],
    ["PARKING_RECORD","record_id|PK,vehicle_id|FK,slot_id|FK,user_id|FK,entry_time,exit_time,status"],
    ["PAYMENT","payment_id|PK,record_id|FK,amount,payment_method,payment_time"]
  ];
  $("erdBox").innerHTML = tables.map(t => `<div class="ent"><h3>${t[0]}</h3><ul>${
    t[1].split(",").map(a => {const p=a.split("|");return `<li>${p[0]}${p[1]?`<b>${p[1]}</b>`:""}</li>`}).join("")
  }</ul></div>`).join("");
}

async function saveEntry() {
  const payload = {
    owner: $("fOwner").value.trim(),
    phone: $("fPhone").value.trim(),
    plate: $("fPlate").value.trim().toUpperCase(),
    type: $("fType").value,
    slot_id: Number($("fSlot").value)
  };
  if (!payload.owner || !payload.phone || !payload.plate || !payload.slot_id) {
    toast("Please fill all fields and select a free slot"); return;
  }
  try {
    await request("entry", payload);
    $("fOwner").value = $("fPhone").value = $("fPlate").value = "";
    await loadDashboard();
    toast(`${payload.plate} parked successfully`);
  } catch(e) { toast(e.message); }
}

async function exitVehicle(plate) {
  try {
    const result = await request("exit", {plate});
    await loadDashboard();
    $("xOut").innerHTML = `<p>${esc(result.vehicle_no)} exited successfully.</p><div class="bill">${money(result.amount)}</div><p>${result.hours} billable hour(s). Payment recorded.</p>`;
    $("xPlate").value = "";
    toast("Payment received · Slot is available");
  } catch(e) { toast(e.message); }
}

async function findVehicle() {
  const plate = $("xPlate").value.trim().toUpperCase();
  const r = state.active.find(x => x.vehicle_no.toUpperCase() === plate);
  if (!r) { $("xOut").innerHTML = "<p>No parked vehicle found with that number.</p>"; return; }
  const b = currentBill(r);
  $("xOut").innerHTML = `<dl style="display:grid;grid-template-columns:auto 1fr;gap:8px 14px;margin-bottom:12px">
    <dt>Owner</dt><dd>${esc(r.customer_name)}</dd><dt>Slot</dt><dd>${esc(r.slot_number)}</dd>
    <dt>Entered</dt><dd>${formatTime(r.entry_time)}</dd><dt>Hours</dt><dd>${b.hours}</dd></dl>
    <div class="bill">${money(b.amount)}</div><button class="pri" id="xPay">Collect payment and exit</button>`;
  $("xPay").onclick = () => exitVehicle(plate);
}

document.querySelectorAll("nav a").forEach(a => a.addEventListener("click", () => {}));
function show() {
  let n = (location.hash || "#dashboard").slice(1);
  if (!$("v-"+n)) n = "dashboard";
  document.querySelectorAll(".view").forEach(v => v.classList.toggle("on", v.id === "v-"+n));
  document.querySelectorAll("nav a").forEach(a => a.classList.toggle("on", a.getAttribute("href") === "#"+n));
  if (n === "slots") renderSlots();
  if (n === "history") renderHistory();
  if (n === "entry") fillSlots();
  window.scrollTo(0,0);
}
addEventListener("hashchange", show);
$("newEntry").onclick = () => location.hash = "#entry";
$("fSave").onclick = saveEntry;
$("xFind").onclick = findVehicle;
$("hSearch").oninput = renderHistory;
$("theme").onclick = () => {
  const root = document.documentElement;
  const dark = root.getAttribute("data-theme") !== "dark";
  root.setAttribute("data-theme", dark ? "dark" : "light");
  $("theme").textContent = dark ? "Light mode" : "Dark mode";
};
show();
loadDashboard();
