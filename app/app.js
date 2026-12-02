/* Aditya ArthSetu BD CRM (single-page app on Supabase) */
(() => {
'use strict';

/* ================= Constants ================= */
const OUTCOMES = [
  { k: 'not_answering',  label: 'Not answering',     stage: 'attempting',     tone: 'grey' },
  { k: 'no_response',    label: 'No response',       stage: 'attempting',     tone: 'grey' },
  { k: 'callback',       label: 'Call back',         stage: 'callback',       tone: 'blue' },
  { k: 'opportunity',    label: 'Funding opportunity', stage: 'opportunity',  tone: 'teal' },
  { k: 'opp_rating',     label: 'Rating opportunity',  stage: 'opp_rating',   tone: 'orchid' },
  { k: 'referral',       label: 'Referral given',      stage: null,           tone: 'green' },
  { k: 'mtg_sched',      label: 'Meeting scheduled', stage: 'mtg_sched',      tone: 'violet' },
  { k: 'mtg_done',       label: 'Meeting done',      stage: 'mtg_done',       tone: 'indigo' },
  { k: 'docs',           label: 'Docs awaited',      stage: 'docs',           tone: 'cyan' },
  { k: 'proposal',       label: 'Proposal sent',     stage: 'proposal',       tone: 'olive' },
  { k: 'won',            label: 'Mandate signed',    stage: 'won',            tone: 'green' },
  { k: 'no_req',         label: 'No requirement',    stage: 'no_req',         tone: 'stone' },
  { k: 'not_interested', label: 'Not interested',    stage: 'not_interested', tone: 'red' },
];
const OUT = Object.fromEntries(OUTCOMES.map(o => [o.k, o]));
const GUIDE = {
  not_answering: 'Phone rang, nobody picked up',
  no_response: 'Not reachable, switched off, or did not respond',
  callback: 'Asked to be contacted again later',
  opportunity: 'A real funding need identified (loan, working capital, refinance etc.)',
  opp_rating: 'A credit rating need identified',
  referral: 'A banker, consultant or CA gave us a lead or an introduction',
  mtg_sched: 'Date and time fixed for a meeting or call',
  mtg_done: 'Meeting held; next step goes in remarks',
  docs: 'Awaiting documents or information from the client',
  proposal: 'Term sheet or proposal shared',
  won: 'Mandate signed with AAS',
  no_req: 'No funding need right now; worth revisiting later',
  not_interested: 'Declined',
};
const STAGES = [
  { k: 'new',            label: 'New lead',          tone: 'grey' },
  { k: 'attempting',     label: 'Trying to reach',   tone: 'grey' },
  { k: 'callback',       label: 'Call back',         tone: 'blue' },
  { k: 'opportunity',    label: 'Funding opportunity', tone: 'teal' },
  { k: 'opp_rating',     label: 'Rating opportunity',  tone: 'orchid' },
  { k: 'mtg_sched',      label: 'Meeting scheduled', tone: 'violet' },
  { k: 'mtg_done',       label: 'Meeting done',      tone: 'indigo' },
  { k: 'docs',           label: 'Docs awaited',      tone: 'cyan' },
  { k: 'proposal',       label: 'Proposal sent',     tone: 'olive' },
  { k: 'won',            label: 'Mandate signed',    tone: 'green' },
  { k: 'no_req',         label: 'No requirement',    tone: 'stone', closed: true },
  { k: 'not_interested', label: 'Not interested',    tone: 'red',   closed: true },
  { k: 'lost',           label: 'Lost',              tone: 'red',   closed: true },
];
const CATS = [
  { k: 'client',     label: 'Client / prospect' },
  { k: 'bank',       label: 'Bank / NBFC' },
  { k: 'consultant', label: 'Consultant' },
  { k: 'ca',         label: 'CA firm' },
  { k: 'dsa',        label: 'DSA / connector' },
  { k: 'other',      label: 'Other' },
];
const CAT = Object.fromEntries(CATS.map(c => [c.k, c]));
const catOf = c => (c && CAT[c.category]) ? c.category : 'client';
const isNet = c => !!c && catOf(c) !== 'client';
// Suggest a type from the name: "SBI ... Bank" -> bank, "Shah & Associates" / "CA ..." -> CA firm, etc.
function guessCat(name) {
  const n = ' ' + String(name || '').toLowerCase().replace(/[.,()\/-]/g, ' ') + ' ';
  if (/\bbank\b|\bbranch\b|\bsidbi\b|\bnabard\b|\bexim\b|\b(sbi|hdfc|icici|axis|kotak|pnb|idbi|canara|indusind|idfc|federal|rbl|bandhan|uco|boi|bob)\b/.test(n)) return 'bank';
  if (/chartered accountant|\bca\b|\bc a\b|&\s*associates|\bassociates\b/.test(n)) return 'ca';
  if (/\bdsa\b|\bconnector\b/.test(n)) return 'dsa';
  if (/consult|advisor|advisory/.test(n)) return 'consultant';
  return null;
}
const keptClient = () => { try { return new Set(JSON.parse(localStorage.getItem('aas.keepClient') || '[]')); } catch (e) { return new Set(); } };
const catChip = k => `<span class="chip plain tone-indigo">${CAT[k]?.label || 'Other'}</span>`;
const STG = Object.fromEntries(STAGES.map((s, i) => [s.k, { ...s, rank: i }]));
const NOT_CONNECTED = new Set(['not_answering', 'no_response']);
const POSITIVE = new Set(['callback', 'opportunity', 'opp_rating', 'referral', 'mtg_sched', 'mtg_done', 'docs', 'proposal', 'won']);
const REQS = ['Term loan', 'Working capital (CC/OD)', 'WCTL', 'Project finance', 'Refinance / takeover', 'LAP', 'Warehouse receipt finance',
  'Supply chain / bill discounting', 'Trade finance / LC-BG', 'NCD / bonds', 'Credit rating', 'IPO / equity', 'Other'];
const SOURCES = ['Cold call', 'Project leads', 'Rating action list', 'Referral', 'Ex-banker network', 'Inbound', 'LinkedIn', 'Existing relationship', 'Other'];
const SHARED = { '': 'Not shared', whatsapp: 'On WhatsApp', email: 'On email', both: 'WhatsApp and email' };
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const ROUTES = {
  today: 'Today', leads: 'Leads', calls: 'Call log', pipeline: 'Pipeline', companies: 'Companies', network: 'Banks & network',
  followups: 'Follow-ups', reports: 'Reports', team: 'Team logins', settings: 'Settings & data',
};
const ADMIN_ROUTES = new Set(['team', 'settings']);

/* ================= Helpers ================= */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => iso(new Date());
const D = s => { const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = D(s); d.setDate(d.getDate() + n); return iso(d); };
const dow = s => D(s).getDay();
const weekStart = s => addDays(s, -((dow(s) + 6) % 7));
const monthStart = s => s.slice(0, 8) + '01';
const monthEnd = s => { const d = D(monthStart(s)); d.setMonth(d.getMonth() + 1); d.setDate(0); return iso(d); };
const addMonths = (s, n) => { const d = D(s); const day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n); const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); d.setDate(Math.min(day, last)); return iso(d); };
const diffDays = (a, b) => Math.round((D(b) - D(a)) / 864e5);
const fmt = (s, o) => D(s).toLocaleDateString('en-IN', o);
const fShort = s => s ? fmt(s, { day: 'numeric', month: 'short' }) : '';
const fMed = s => s ? fmt(s, { day: 'numeric', month: 'short', year: 'numeric' }) : '';
const fDay = s => fmt(s, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const fWk = s => fmt(s, { weekday: 'short', day: 'numeric', month: 'short' });
const norm = s => String(s || '').toLowerCase().replace(/&/g, ' ')
  .replace(/\b(pvt|private|ltd|limited|llp|inc|co|company|the|india|and|mfg|industries)\b/g, ' ').replace(/[^a-z0-9]/g, '');
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
  const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 0x3 | 0x8)).toString(16); }));
const plural = (n, w, ws) => `${n} ${n === 1 ? w : (ws || w + 's')}`;
const firstName = s => String(s || '').trim().split(/\s+/)[0] || '';
const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

const ICON = {
  search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  left: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m15 6-6 6 6 6"/></svg>',
  right: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="m9 6 6 6-6 6"/></svg>',
  edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 20h4L19 9l-4-4L4 16v4Z"/></svg>',
  user: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>',
};
const sunSVG = (cls = 'sunmark', light = false) => `<svg class="${cls}" viewBox="0 0 100 64" aria-hidden="true"><defs><linearGradient id="sg${light ? 'l' : ''}" x1="0" x2="1"><stop offset="0" stop-color="${light ? '#fbd9a8' : '#f6a83e'}"/><stop offset="1" stop-color="${light ? '#f8c08f' : '#ec4430'}"/></linearGradient></defs><g stroke="url(#sg${light ? 'l' : ''})" stroke-width="${light ? 5 : 7}" stroke-linecap="round" fill="none"><path d="M34 60 A16 16 0 0 1 66 60"/><path d="M74 60H94M70.8 48 88.1 38M62 39.2 72 21.9M50 36V16M38 39.2 28 21.9M29.2 48 11.9 38M26 60H6"/></g></svg>`;
const wordmark = () => `<div class="wordmark" aria-label="Aditya ArthSetu"><span class="w1">ADITYA</span><span class="w2">ARTHSETU</span><span class="tag">illuminating financial pathways</span></div>`;
const chip = (k, map = OUT) => { const o = map[k] || STG[k]; return o ? `<span class="chip tone-${o.tone}">${esc(o.label)}</span>` : ''; };
const stageChip = k => chip(k, STG);

/* ================= State ================= */
const CFG = window.AAS_CONFIG || {};
let sb = null;
const S = {
  session: null, me: null, loaded: false, sync: 'wait',
  companies: new Map(), acts: new Map(), profiles: new Map(),
  settings: { daily_target: 10, workdays: [1, 2, 3, 4, 5], holidays: [] },
  route: 'today', drawerId: null, chan: null,
  leads: new Map(), batches: new Map(), leadId: null, leadsMissing: false,
};
const UI = {
  calls: { range: 'week', from: '', to: '', outcome: '', by: '', q: '' },
  companies: { q: '', stage: '', source: '', sort: 'recent' },
  pipeline: { q: '' },
  reports: { mode: 'week', anchor: today(), by: '' },
  leads: { batch: '', pri: '', status: 'new', q: '', who: '' },
  network: { cat: '', q: '' },
  overview: { period: 'week' },
};
const isAdmin = () => S.me?.role === 'admin';
const meId = () => S.me?.id;
const personName = id => S.profiles.get(id)?.full_name || S.profiles.get(id)?.email || '';
const byName = a => (a.by_id && personName(a.by_id)) || a.by_name || '—';
const canEditAct = a => isAdmin() || (a.by_id && a.by_id === meId());

/* ---------- derived data ---------- */
function actsFor(cid) {
  return [...S.acts.values()].filter(a => a.company_id === cid)
    .sort((a, b) => (b.call_date.localeCompare(a.call_date)) || String(b.created_at).localeCompare(String(a.created_at)));
}
function lastAct(cid) { return actsFor(cid)[0] || null; }
function lastActsMap() {
  const m = new Map();
  for (const a of S.acts.values()) {
    const cur = m.get(a.company_id);
    if (!cur || a.call_date > cur.call_date || (a.call_date === cur.call_date && String(a.created_at) > String(cur.created_at))) m.set(a.company_id, a);
  }
  return m;
}
function callCount() { const m = new Map(); for (const a of S.acts.values()) m.set(a.company_id, (m.get(a.company_id) || 0) + 1); return m; }
function isWorkday(s) { return (S.settings.workdays || []).includes(dow(s)) && !(S.settings.holidays || []).includes(s); }
function workdaysIn(from, to) { let n = 0; for (let d = from; d <= to; d = addDays(d, 1)) if (isWorkday(d)) n++; return n; }
function nextStage(cur, outcome) {
  const s = OUT[outcome]?.stage || cur;
  if (cur === 'won' && outcome !== 'won') return cur;
  if (s === 'attempting' && cur && STG[cur] && !STG[cur].closed && STG[cur].rank > STG.attempting.rank) return cur;
  return s;
}
function dueHTML(date, time) {
  if (!date) return '';
  const n = diffDays(today(), date);
  const t = time ? ` · ${esc(time)}` : '';
  if (n < 0) return `<span class="due over">Overdue · ${fShort(date)}</span>`;
  if (n === 0) return `<span class="due today">Today${t}</span>`;
  if (n === 1) return `<span class="due today">Tomorrow${t}</span>`;
  if (n < 7) return `<span class="due later">${fWk(date)}${t}</span>`;
  return `<span class="due later">${fMed(date)}${t}</span>`;
}
function primaryContact(c) { return (c.contacts || [])[0] || null; }
function phoneHTML(str) {
  if (!str) return '';
  return String(str).split(/\s*[\/,;]\s*/).filter(Boolean).map(p => {
    const digits = p.replace(/\D/g, '').replace(/^0+/, '');
    const mobile = /^[6-9]\d{9}$/.test(digits) ? '91' + digits : (/^91[6-9]\d{9}$/.test(digits) ? digits : null);
    return `<span class="phone"><span class="tab">${esc(p)}</span><button class="iconbtn" title="Copy number" data-act="copy" data-text="${esc(p)}">${ICON.copy}</button>${mobile ? `<a class="wa" href="https://wa.me/${mobile}" target="_blank" rel="noopener" title="Open WhatsApp chat">WA</a>` : ''}</span>`;
  }).join('');
}

/* ================= Boot & auth ================= */
const root = () => $('#root');

function renderSetupNeeded() {
  root().innerHTML = `<div class="setupcard">${wordmark()}<h2>Almost there</h2>
    <p>This copy of the CRM isn't connected to its database yet. Open <code>config.js</code> and paste your Supabase project URL and anon key, then upload the folder again.</p>
    <p class="muted small">The step-by-step guide is in <code>SETUP-GUIDE.md</code> in the same folder.</p></div>`;
}

async function boot() {
  if (!CFG.supabaseUrl || !CFG.supabaseAnonKey || !window.supabase) return renderSetupNeeded();
  sb = window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true } });
  sb.auth.onAuthStateChange((ev, sess) => {
    if (ev === 'SIGNED_OUT') { teardown(); renderLogin(); }
    else if (sess) S.session = sess;
  });
  const { data } = await sb.auth.getSession();
  if (data?.session) startApp(data.session); else renderLogin();
}

function renderLogin(msg = '') {
  document.title = 'Sign in · AAS BD Desk';
  root().innerHTML = `<div class="login">${sunSVG('login-rays', true)}
    <div class="login-card">
      <div class="head">${wordmark()}${sunSVG()}</div>
      <div><h1>BD Desk</h1><p class="muted small" style="margin:4px 0 0">Sign in with the email and password your admin gave you.</p></div>
      <form id="login-form" novalidate>
        <label class="f">Email<input type="email" id="li-email" autocomplete="username" required></label>
        <label class="f">Password<input type="password" id="li-pass" autocomplete="current-password" required></label>
        <div class="err" id="li-err">${esc(msg)}</div>
        <button class="btn primary" type="submit" id="li-btn">Sign in</button>
      </form>
      <div class="login-foot">Forgot your password? Ask your admin to reset it from Team logins.</div>
    </div></div>`;
  $('#li-email').focus();
  $('#login-form').addEventListener('submit', async e => {
    e.preventDefault();
    const btn = $('#li-btn'); btn.disabled = true; btn.textContent = 'Signing in…';
    const { data, error } = await sb.auth.signInWithPassword({ email: $('#li-email').value.trim(), password: $('#li-pass').value });
    if (error) {
      btn.disabled = false; btn.textContent = 'Sign in';
      $('#li-err').textContent = /invalid/i.test(error.message) ? 'Email or password is wrong. Please check and try again.'
        : /banned/i.test(error.message) ? 'This login has been switched off. Please contact your admin.' : error.message;
      return;
    }
    startApp(data.session);
  });
}

async function startApp(session) {
  S.session = session;
  root().innerHTML = '<div class="loading">Loading your desk…</div>';
  const { data: prof, error } = await sb.from('profiles').select('*').eq('id', session.user.id).maybeSingle();
  if (error || !prof || !prof.active) {
    root().innerHTML = `<div class="setupcard">${wordmark()}<h2>${prof && !prof.active ? 'This login is switched off' : 'Your account is not set up'}</h2>
      <p>${error ? esc(error.message) : 'Please contact your admin.'}</p><div><button class="btn" data-act="signout">Sign out</button></div></div>`;
    return;
  }
  S.me = prof;
  const h = (location.hash || '').slice(1);
  S.route = ROUTES[h] && (!ADMIN_ROUTES.has(h) || isAdmin()) ? h : 'today';
  renderShell();
  await loadAll();
  subscribe();
}

function teardown() {
  if (S.chan) { try { sb.removeChannel(S.chan); } catch (e) { /* ignore */ } }
  S.chan = null; S.me = null; S.loaded = false; S.drawerId = null;
  S.companies.clear(); S.acts.clear(); S.profiles.clear(); S.leads.clear(); S.batches.clear(); S.leadId = null;
  $('#layer')?.remove();
}

async function fetchAll(table) {
  const out = []; const step = 1000;
  for (let from = 0; ; from += step) {
    const { data, error } = await sb.from(table).select('*').range(from, from + step - 1);
    if (error) throw error;
    out.push(...data);
    if (data.length < step) break;
  }
  // Deleted rows stay in the central database but never show in the app.
  return out.filter(r => !r.deleted_at);
}

async function loadAll() {
  try {
    const [cos, acts, profs, set] = await Promise.all([
      fetchAll('companies'), fetchAll('activities'),
      sb.from('profiles').select('*'), sb.from('settings').select('*').eq('id', 1).maybeSingle(),
    ]);
    S.companies = new Map(cos.map(r => [r.id, r]));
    S.hasCategory = !cos.length || cos.some(r => 'category' in r);
    S.acts = new Map(acts.map(r => [r.id, r]));
    S.profiles = new Map((profs.data || []).map(r => [r.id, r]));
    if (set.data) S.settings = set.data;
    try {
      const [bs, ls] = await Promise.all([fetchAll('lead_batches'), fetchAll('leads')]);
      S.batches = new Map(bs.map(r => [r.id, r])); S.leads = new Map(ls.map(r => [r.id, r])); S.leadsMissing = false;
    } catch (e) { S.leadsMissing = true; }
    S.loaded = true;
    render();
  } catch (e) {
    $('#view').innerHTML = `<div class="banner">Couldn't load data: ${esc(e.message || e)}. Check your internet connection and refresh the page.</div>`;
  }
}

function subscribe() {
  const apply = (key) => p => {
    const map = S[key];
    if (p.eventType === 'DELETE' || p.new?.deleted_at) map.delete((p.new || p.old).id); else map.set(p.new.id, p.new);
    scheduleRender();
  };
  S.chan = sb.channel('aas-crm-live')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'companies' }, apply('companies'))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'activities' }, apply('acts'))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'leads' }, apply('leads'))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'lead_batches' }, apply('batches'))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'settings' }, p => { if (p.new) S.settings = p.new; scheduleRender(); })
    .subscribe(status => {
      S.sync = status === 'SUBSCRIBED' ? 'live' : (['CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'].includes(status) ? 'off' : 'wait');
      renderSync();
    });
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.loaded) loadAll(); });

/* ================= Writes ================= */
async function saveCompany(row) {
  let { data, error } = await sb.from('companies').upsert(row).select().single();
  if (error && /category/.test(error.message || '') && 'category' in row) {   // 05 SQL not run yet
    const { category, ...rest } = row; ({ data, error } = await sb.from('companies').upsert(rest).select().single());
    S.hasCategory = false;
    if (!error && category && category !== 'client') setTimeout(() => toast(`Saved, but the type (${CAT[category]?.label}) could not be saved. The database needs one update: ${isAdmin() ? 'run supabase/05_banks_network.sql in Supabase' : 'please tell Vivek'}.`, true), 2600);
  }
  if (error) throw error;
  S.companies.set(data.id, data); return data;
}
async function patchCompany(id, patch) {
  const { data, error } = await sb.from('companies').update(patch).eq('id', id).select().single();
  if (error) throw error;
  S.companies.set(data.id, data); scheduleRender(); return data;
}
async function saveAct(row) {
  const { data, error } = await sb.from('activities').upsert(row).select().single();
  if (error) throw error;
  S.acts.set(data.id, data); return data;
}
// "Delete" only hides a record: it is stamped deleted_at / deleted_by and kept
// in the central database for good.
async function delRow(table, id) {
  const { data, error } = await sb.from(table).update({ deleted_at: new Date().toISOString(), deleted_by: meId() }).eq('id', id).select('id');
  if (error && /deleted_(at|by)/.test(error.message || '')) {   // database not upgraded yet (04 SQL not run)
    const r = await sb.from(table).delete().eq('id', id); if (r.error) throw r.error; return;
  }
  if (error) throw error;
  if (!data || !data.length) throw new Error("You don't have permission to do that. Ask your admin.");
}
const fail = e => toast(friendlyErr(e), true);
function friendlyErr(e) {
  const m = String(e?.message || e || 'Something went wrong');
  if (/row-level security|permission|42501/i.test(m)) return "You don't have permission to do that. Ask your admin.";
  if (/failed to fetch|networkerror|network request failed/i.test(m)) return 'No internet connection. Please try again.';
  return m;
}

/* ================= Shell ================= */
function navHTML() {
  const links = ['today', 'leads', 'calls', 'pipeline', 'companies', 'network', 'followups', 'reports'];
  const adm = ['team', 'settings'];
  const a = k => `<a href="#${k}" data-nav="${k}" class="${S.route === k ? 'on' : ''}"><span>${k === 'today' && isAdmin() ? 'Overview' : ROUTES[k]}</span><span class="count" data-count="${k}" hidden></span></a>`;
  return `<nav class="nav">${links.map(a).join('')}${isAdmin() ? `<div class="eyebrow nav-label">Admin</div>${adm.map(a).join('')}` : ''}</nav>`;
}
function renderShell() {
  document.title = 'AAS BD Desk';
  shownRoute = null;
  root().innerHTML = `<div class="app">
    <aside class="rail">
      <div class="brand">${wordmark()}</div>
      ${navHTML()}
      <div class="me">
        <div class="who">${ICON.user.replace('<svg', '<svg width="16" height="16"')}<strong>${esc(S.me.full_name || S.me.email)}</strong><span class="role">${isAdmin() ? 'Admin' : 'User'}</span></div>
        <div class="sync wait" id="sync">Connecting…</div>
        <div class="row"><button class="btn sm" data-act="password">Change password</button><button class="btn sm ghost" data-act="signout">Sign out</button></div>
      </div>
    </aside>
    <div class="main">
      <div class="mobile-head"><div class="top">${wordmark()}<button class="btn sm" data-act="account">${esc(firstName(S.me.full_name) || 'Account')}</button></div>${navHTML()}</div>
      <header class="topbar">
        <h1 id="vt"></h1><div class="spacer"></div>
        <div class="search">${ICON.search}<input type="search" id="gs" placeholder="Search company, person or number" autocomplete="off"><div class="search-results" id="gs-res" hidden></div></div>
        <button class="btn primary" data-act="log">${ICON.plus}Log a call</button>
      </header>
      <main class="view" id="view"><div class="loading">Loading…</div></main>
    </div>
  </div><div id="layer"></div>`;
  wireSearch();
  renderSync();
}
function renderSync() {
  const el = $('#sync'); if (!el) return;
  el.className = 'sync ' + (S.sync === 'live' ? '' : S.sync);
  el.textContent = S.sync === 'live' ? 'Live · changes show instantly' : S.sync === 'off' ? 'Offline · refresh to update' : 'Connecting…';
}

let renderQueued = false;
function scheduleRender() { if (renderQueued) return; renderQueued = true; requestAnimationFrame(() => { renderQueued = false; render(); }); }
let shownRoute = null;
function render() {
  if (!S.me || !$('#view')) return;
  if (!S.loaded) return;
  const v = VIEWS[S.route];
  $$('[data-nav]').forEach(a => a.classList.toggle('on', a.dataset.nav === S.route));
  $('#vt').textContent = S.route === 'today' && isAdmin() ? 'Overview' : ROUTES[S.route];
  if (shownRoute !== S.route) { $('#view').innerHTML = v.shell ? v.shell() : '<div id="vb"></div>'; shownRoute = S.route; v.wire?.(); }
  v.body();
  updateCounts();
  if (S.drawerId) renderDrawer(); else if (S.leadId) renderLeadDrawer();
}
function updateCounts() {
  const t = today(); let over = 0, due = 0;
  for (const c of S.companies.values()) if (c.next_follow_up) { if (c.next_follow_up < t) over++; else if (c.next_follow_up === t) due++; }
  $$('[data-count="followups"]').forEach(el => { el.hidden = !(over + due); el.textContent = over + due; el.classList.toggle('alert', over > 0); });
  const n = [...S.acts.values()].filter(a => a.call_date === t).length;
  $$('[data-count="calls"]').forEach(el => { el.hidden = !n; el.textContent = n; });
  const idx = coByNorm(); let fresh = 0; const seen = new Set(sortedBatches().map(b => b.id));
  for (const l of S.leads.values()) if (seen.has(l.batch_id) && !leadIsNet(l, idx) && leadState(l, idx).k === 'new') fresh++;
  $$('[data-count="leads"]').forEach(el => { el.hidden = !fresh; el.textContent = fresh; });
  const kept = keptClient(); const toSort = [...S.companies.values()].filter(c => !isNet(c) && !kept.has(c.id) && guessCat(c.name)).length;
  $$('[data-count="network"]').forEach(el => { el.hidden = !toSort; el.textContent = toSort; el.classList.toggle('alert', toSort > 0); el.title = 'Names in Companies that look like banks, CAs or consultants'; });
}
window.addEventListener('hashchange', () => {
  const h = location.hash.slice(1);
  if (!S.me) return;
  if (ROUTES[h] && (!ADMIN_ROUTES.has(h) || isAdmin())) { S.route = h; render(); window.scrollTo(0, 0); }
});

/* ---------- global search ---------- */
function wireSearch() {
  const inp = $('#gs'), res = $('#gs-res');
  let hits = [], hl = 0;
  const draw = () => {
    const q = inp.value.trim().toLowerCase(); const qd = q.replace(/\D/g, '');
    if (!q) { res.hidden = true; return; }
    hits = [...S.companies.values()].filter(c => {
      if (c.name.toLowerCase().includes(q) || norm(c.name).includes(norm(q))) return true;
      return (c.contacts || []).some(p => (p.name || '').toLowerCase().includes(q) || (qd.length >= 4 && String(p.phone || '').replace(/\D/g, '').includes(qd)));
    }).slice(0, 8);
    hl = 0;
    res.innerHTML = hits.length ? hits.map((c, i) => `<button class="${i === hl ? 'hl' : ''}" data-act="open" data-id="${c.id}"><div><strong>${esc(c.name)}</strong></div><div class="small muted">${esc([isNet(c) ? CAT[catOf(c)].label : '', (c.contacts || []).map(p => p.name).filter(Boolean).join(', ') || (isNet(c) ? '' : STG[c.stage]?.label || '')].filter(Boolean).join(' · '))}</div></button>`).join('')
      : `<div class="empty small">No match. <button class="btn sm" data-act="newco" data-name="${esc(inp.value.trim())}">Add “${esc(inp.value.trim())}”</button></div>`;
    res.hidden = false;
  };
  inp.addEventListener('input', draw);
  inp.addEventListener('focus', draw);
  inp.addEventListener('keydown', e => {
    if (e.key === 'Escape') { inp.value = ''; res.hidden = true; inp.blur(); }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); hl = Math.max(0, Math.min(hits.length - 1, hl + (e.key === 'ArrowDown' ? 1 : -1))); $$('button', res).forEach((b, i) => b.classList.toggle('hl', i === hl)); }
    if (e.key === 'Enter' && hits[hl]) { openDrawer(hits[hl].id); inp.value = ''; res.hidden = true; inp.blur(); }
  });
  document.addEventListener('click', e => { if (!e.target.closest('.search')) res.hidden = true; });
}

/* ================= Views ================= */
const VIEWS = {};

/* ---------- Today ---------- */
VIEWS.today = {
  body() {
    if (isAdmin()) return adminOverview();
    const t = today(), wk = weekStart(t), wkEnd = addDays(wk, 6);
    const acts = [...S.acts.values()];
    const todays = acts.filter(a => a.call_date === t).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
    const mine = isAdmin() ? todays : todays.filter(a => a.by_id === meId());
    const weekN = acts.filter(a => a.call_date >= wk && a.call_date <= wkEnd && (isAdmin() || a.by_id === meId())).length;
    const tgt = S.settings.daily_target || 10;
    const wkTgt = tgt * workdaysIn(wk, wkEnd);
    const cos = [...S.companies.values()];
    const over = cos.filter(c => c.next_follow_up && c.next_follow_up < t).sort((a, b) => a.next_follow_up.localeCompare(b.next_follow_up));
    const due = cos.filter(c => c.next_follow_up === t).sort((a, b) => String(a.next_follow_up_time || '').localeCompare(String(b.next_follow_up_time || '')));
    const mtgs = cos.filter(c => c.meeting_date && c.meeting_date >= t).sort((a, b) => a.meeting_date.localeCompare(b.meeting_date));
    const pct = (n, d) => d ? Math.min(100, Math.round(n / d * 100)) : 0;
    const la = lastActsMap();
    $('#view').innerHTML = `
      <div><div class="eyebrow">${esc(fDay(t))}</div><h2 style="margin-top:4px">Good ${new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 17 ? 'afternoon' : 'evening'}, ${esc(firstName(S.me.full_name) || 'there')}</h2></div>
      <div class="stats">
        <div class="stat"><span class="eyebrow">Calls today</span><span class="v">${mine.length}<small> / ${tgt}</small></span><div class="meter"><i style="width:${pct(mine.length, tgt)}%"></i></div></div>
        <div class="stat"><span class="eyebrow">This week</span><span class="v">${weekN}<small> / ${wkTgt}</small></span><div class="meter"><i style="width:${pct(weekN, wkTgt)}%"></i></div></div>
        <div class="stat"><span class="eyebrow">Follow-ups today</span><span class="v">${due.length}</span><span class="small muted">${due.length ? 'Due before end of day' : 'Nothing due'}</span></div>
        <div class="stat"><span class="eyebrow">Overdue</span><span class="v ${over.length ? 'alert' : ''}">${over.length}</span><span class="small muted">${over.length ? 'Missed follow-up dates' : 'All caught up'}</span></div>
        <div class="stat"><span class="eyebrow">Meetings ahead</span><span class="v">${mtgs.length}</span><span class="small muted">${mtgs[0] ? 'Next: ' + esc(fShort(mtgs[0].meeting_date)) : 'None fixed'}</span></div>
      </div>
      <div class="cols">
        <div class="stack">
          <section class="panel"><div class="ph"><h2>Follow-ups due</h2><a class="btn sm ghost" href="#followups">All follow-ups</a></div>
            <div class="pb flush list">${[...over, ...due].length ? [...over, ...due].map(c => fuRow(c, la.get(c.id))).join('')
              : `<div class="empty"><strong>No follow-ups due today</strong><span>Call backs you schedule while logging calls appear here on the day.</span></div>`}</div></section>
        </div>
        <div class="stack">
          ${leadsTodayPanel()}
          <section class="panel"><div class="ph"><h2>Upcoming meetings</h2></div>
            <div class="pb flush list">${mtgs.length ? mtgs.slice(0, 6).map(c => `<div class="li"><span class="t" data-act="open" data-id="${c.id}">${esc(c.name)}</span><div class="r">${dueHTML(c.meeting_date, c.meeting_time)}</div><span class="s">${esc(primaryContact(c)?.name || '')}</span></div>`).join('')
              : `<div class="empty"><span>No meetings fixed yet. Pick “Meeting scheduled” when logging a call to add one.</span></div>`}</div></section>
          <section class="panel"><div class="ph"><h2>${isAdmin() ? 'Logged today' : 'Your calls today'}</h2><span class="muted small">${plural(mine.length, 'call')}</span></div>
            <div class="pb flush list">${mine.length ? mine.map(a => { const c = S.companies.get(a.company_id); return `<div class="li"><span class="t" data-act="open" data-id="${a.company_id}">${esc(c?.name || 'Company')}</span><div class="r">${chip(a.outcome)}</div><span class="s">${esc([a.person, isAdmin() ? byName(a) : ''].filter(Boolean).join(' · '))}</span></div>`; }).join('')
              : `<div class="empty"><strong>No calls logged yet today</strong><button class="btn primary sm" data-act="log">${ICON.plus}Log a call</button></div>`}</div></section>
        </div>
      </div>`;
  },
};
/* ---------- Admin overview (Vivek's home page) ---------- */
const OPEN_STAGES = ['opportunity', 'opp_rating', 'mtg_sched', 'mtg_done', 'docs', 'proposal'];
const PERSON_TONES = ['var(--t-blue)', 'var(--t-teal)', 'var(--t-violet)', 'var(--t-olive)', 'var(--t-indigo)', 'var(--t-cyan)'];
function adminOverview() {
  const t = today(), P = UI.overview.period;
  const [from, to] = P === 'today' ? [t, t] : P === 'month' ? [monthStart(t), monthEnd(t)] : [weekStart(t), addDays(weekStart(t), 6)];
  const acts = [...S.acts.values()];
  const inP = acts.filter(a => a.call_date >= from && a.call_date <= to);
  const tgt = S.settings.daily_target || 10;
  // people: active callers, plus anyone who logged calls in the period
  const ids = new Set(callers().map(p => p.id)); inP.forEach(a => a.by_id && ids.add(a.by_id));
  const people = [...ids].map(id => S.profiles.get(id) || { id, full_name: 'Unknown' }).sort((a, b) => (a.role === 'admin') - (b.role === 'admin') || String(a.full_name).localeCompare(String(b.full_name)));
  const tone = id => PERSON_TONES[Math.max(0, people.findIndex(p => p.id === id)) % PERSON_TONES.length];
  const nCallers = Math.max(1, callers().length);
  const wdP = workdaysIn(from, P === 'today' ? t : (to > t ? t : to)) || 1;
  const teamTgt = tgt * nCallers * (P === 'today' ? 1 : workdaysIn(from, to));
  const conn = a => !NOT_CONNECTED.has(a.outcome);
  const pct = (n, d) => d ? Math.round(n / d * 100) : 0;
  const cos = [...S.companies.values()]; const la = lastActsMap();
  const openCos = cos.filter(c => !isNet(c) && OPEN_STAGES.includes(c.stage));
  const openCr = openCos.reduce((s2, c) => s2 + (Number(c.amount_cr) || 0), 0);
  const owner = c => la.get(c.id)?.by_id || null;
  const over = cos.filter(c => c.next_follow_up && c.next_follow_up < t);
  const noDate = cos.filter(c => !isNet(c) && OPEN_STAGES.concat(['callback']).includes(c.stage) && !c.next_follow_up);
  const mtgs = cos.filter(c => c.meeting_date && c.meeting_date >= t && c.meeting_date <= addDays(t, 7)).sort((a, b) => a.meeting_date.localeCompare(b.meeting_date));
  const won = inP.filter(a => a.outcome === 'won').length;
  const label = P === 'today' ? 'today' : P === 'month' ? 'this month' : 'this week';

  // per person
  const rowsP = people.map(p => {
    const mine = inP.filter(a => a.by_id === p.id), tdy = acts.filter(a => a.by_id === p.id && a.call_date === t);
    const last = acts.filter(a => a.by_id === p.id).sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0];
    const days = P === 'today' ? 1 : wdP;
    return { p, mine, tdy, last, avg: mine.length / days, ov: over.filter(c => owner(c) === p.id).length,
      lists: sortedBatchesAll().filter(b => visTo(b).includes(p.id)) };
  });

  // last 10 working days, stacked by person
  const days = []; for (let d = t; days.length < 10; d = addDays(d, -1)) if (isWorkday(d)) days.unshift(d);
  const dayTot = d => acts.filter(a => a.call_date === d).length;
  const maxDay = Math.max(tgt * nCallers, ...days.map(dayTot), 1);

  // lists coverage
  const idx = coByNorm();
  const lists = sortedBatchesAll().map(b => ({ b, st: batchStats(b.id, idx) })).filter(x => x.st.total);

  const timeOf = a => { if (!a?.created_at) return ''; const d = new Date(a.created_at); return d.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }); };
  const seg = [['today', 'Today'], ['week', 'This week'], ['month', 'This month']];
  const recent = acts.slice().sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))).slice(0, 8);

  $('#view').innerHTML = `
    <div class="row" style="justify-content:space-between;align-items:flex-end">
      <div><div class="eyebrow">${esc(fDay(t))}</div><h2 style="margin-top:4px">Team overview</h2></div>
      <div class="seg" role="group" aria-label="Period">${seg.map(([k, l]) => `<button data-act="ovp" data-k="${k}" class="${P === k ? 'on' : ''}">${l}</button>`).join('')}</div>
    </div>
    <div class="funnel">
      <div><span class="eyebrow">Calls ${label}</span><span class="v">${inP.length}<small class="muted" style="font-size:13px"> / ${teamTgt}</small></span><div class="meter"><i style="width:${Math.min(100, pct(inP.length, teamTgt))}%"></i></div><span class="p">${pct(inP.length, teamTgt)}% of team target</span></div>
      <div><span class="eyebrow">Connected</span><span class="v">${inP.filter(conn).length}</span><span class="p">${pct(inP.filter(conn).length, inP.length)}% of calls</span></div>
      <div><span class="eyebrow">Positive</span><span class="v">${inP.filter(a => POSITIVE.has(a.outcome)).length}</span><span class="p">${pct(inP.filter(a => POSITIVE.has(a.outcome)).length, inP.filter(conn).length)}% of connected</span></div>
      <div><span class="eyebrow">Meetings fixed</span><span class="v">${inP.filter(a => a.outcome === 'mtg_sched').length}</span><span class="p">${mtgs.length} in next 7 days</span></div>
      <div><span class="eyebrow">Open pipeline</span><span class="v">${openCos.length}</span><span class="p">${openCr ? crore(openCr) + ' in requirements' : 'opportunities to proposals'}</span></div>
      <div><span class="eyebrow">Mandates ${label}</span><span class="v">${won}</span><span class="p">${cos.filter(c => c.stage === 'won').length} signed in all</span></div>
    </div>

    <section class="panel"><div class="ph"><h2>Team</h2><span class="muted small">Daily target ${tgt} calls per person</span></div>
      <div class="pb flush tablewrap"><table class="t"><thead><tr><th>Person</th><th style="min-width:150px">Today</th><th>Last call</th><th class="n">Calls ${label}</th><th class="n">Per day</th><th class="n">Connected</th><th class="n">Positive</th><th class="n">Meetings</th><th class="n">Profiles sent</th><th class="n">Overdue</th><th class="n">Lists</th></tr></thead><tbody>
      ${rowsP.map(r => { const m = r.mine; return `<tr>
        <td><span class="row" style="gap:8px;flex-wrap:nowrap"><i style="width:9px;height:9px;border-radius:2px;background:${tone(r.p.id)};flex:none"></i><strong>${esc(r.p.full_name || r.p.email)}</strong></span>${r.p.role === 'admin' ? '<div class="small muted">Admin</div>' : ''}</td>
        <td><span class="num"><strong>${r.tdy.length}</strong> / ${tgt}</span><div class="meter"><i style="width:${Math.min(100, pct(r.tdy.length, tgt))}%"></i></div></td>
        <td class="small">${r.last ? (r.last.call_date === t ? timeOf(r.last) + ' today' : esc(fShort(r.last.call_date)) + ', ' + ago(r.last.call_date)) : '<span class="muted">Never</span>'}</td>
        <td class="n"><strong>${m.length}</strong></td>
        <td class="n">${r.avg.toFixed(1)}</td>
        <td class="n">${m.filter(conn).length} <span class="muted small">${pct(m.filter(conn).length, m.length)}%</span></td>
        <td class="n">${m.filter(a => POSITIVE.has(a.outcome)).length}</td>
        <td class="n">${m.filter(a => ['mtg_sched', 'mtg_done'].includes(a.outcome)).length}</td>
        <td class="n">${m.filter(a => a.profile_shared).length}</td>
        <td class="n">${r.ov ? `<strong style="color:var(--t-red)">${r.ov}</strong>` : '<span class="muted">0</span>'}</td>
        <td class="n">${r.lists.length}</td></tr>`; }).join('')}
      </tbody></table></div></section>

    <div class="cols">
      <section class="panel"><div class="ph"><h2>Calls per day</h2><span class="muted small">Last 10 working days · dashed line: team target ${tgt * nCallers}</span></div>
        <div class="pb"><div class="daychart">${days.map(d => { const n = dayTot(d);
          return `<div class="col"><div class="b stackb" style="height:${Math.round(n / maxDay * 110)}px;background:none;display:flex;flex-direction:column-reverse;overflow:visible">${people.map(p => { const k = acts.filter(a => a.call_date === d && a.by_id === p.id).length; return k ? `<i title="${esc(p.full_name)}: ${k}" style="display:block;height:${n ? k / n * 100 : 0}%;background:${tone(p.id)}"></i>` : ''; }).join('')}<span>${n}</span></div><span class="lbl">${d === t ? 'Today' : DOW[dow(d)] + ' ' + D(d).getDate()}</span></div>`; }).join('')}
          <div class="target" style="bottom:${Math.round(tgt * nCallers / maxDay * 110) + 24}px"><em>${tgt * nCallers}</em></div></div>
          <div class="row small" style="margin-top:10px;gap:14px">${people.map(p => `<span class="row" style="gap:6px"><i style="width:9px;height:9px;border-radius:2px;background:${tone(p.id)}"></i>${esc(firstName(p.full_name) || p.email)}</span>`).join('')}</div></div></section>
      <section class="panel"><div class="ph"><h2>Open pipeline</h2><a class="btn sm ghost" href="#pipeline">Open pipeline</a></div>
        <div class="pb bars">${STAGES.filter(st => !st.closed && st.k !== 'new').map(st => { const L = cos.filter(c => !isNet(c) && c.stage === st.k); const cr = L.reduce((s2, c) => s2 + (Number(c.amount_cr) || 0), 0); const mx = Math.max(1, ...STAGES.map(x => cos.filter(c => !isNet(c) && c.stage === x.k).length));
          return `<div class="bar tone-${st.tone}"><span>${st.label}</span><div class="track"><div class="fill" style="width:${L.length / mx * 100}%;background:var(--c)"></div></div><span class="n">${L.length}</span></div>${cr ? `<div class="small muted" style="margin:-6px 0 0 150px">${crore(cr)}</div>` : ''}`; }).join('')}</div></section>
    </div>

    <section class="panel"><div class="ph"><h2>Leads lists</h2><a class="btn sm ghost" href="#leads">Open leads</a></div>
      <div class="pb flush tablewrap">${lists.length ? `<table class="t"><thead><tr><th>List</th><th>Given to</th><th>Given on</th><th style="min-width:160px">Called</th><th class="n">Not called</th><th class="n">Positive</th><th class="n">Not relevant</th><th>Last call from list</th></tr></thead><tbody>
      ${lists.map(({ b, st }) => { const ls = [...S.leads.values()].filter(l => l.batch_id === b.id); const lastDate = ls.map(l => leadState(l, idx)).filter(x => x.last).map(x => x.last.call_date).sort().pop();
        const stale = st.new && (!lastDate || diffDays(lastDate, t) >= 3);
        return `<tr class="click" data-act="ovbatch" data-id="${b.id}"><td><strong>${esc(b.name)}</strong></td><td>${visNames(b) ? esc(visNames(b)) : '<span class="muted">Hidden</span>'}</td><td class="small">${esc(fShort(b.provided_on))} · ${ago(b.provided_on)}</td>
          <td><span class="num">${st.reached} of ${st.open}</span> <span class="muted small">${pct(st.reached, st.open)}%</span><div class="meter"><i style="width:${pct(st.reached, st.open)}%"></i></div></td>
          <td class="n">${st.new}</td><td class="n">${st.positive || '<span class="muted">0</span>'}</td><td class="n">${st.dropped || '<span class="muted">0</span>'}</td>
          <td class="small">${lastDate ? esc(fShort(lastDate)) + ', ' + ago(lastDate) : '<span class="muted">Not started</span>'}${stale ? ' <span class="chip tone-red">Idle</span>' : ''}</td></tr>`; }).join('')}</tbody></table>` : '<div class="empty"><span>No leads lists yet.</span></div>'}</div></section>

    <div class="cols">
      <div class="stack">
        <section class="panel"><div class="ph"><h2>Needs attention</h2></div>
          <div class="pb flush list">
            <div class="li"><span class="t">Overdue follow-ups</span><div class="r"><strong style="color:${over.length ? 'var(--t-red)' : 'inherit'}">${over.length}</strong></div><span class="s">${people.map(p => { const n = over.filter(c => owner(c) === p.id).length; return n ? esc(firstName(p.full_name)) + ' ' + n : ''; }).filter(Boolean).join(' · ') || 'None'}</span></div>
            <div class="li"><span class="t">Live leads with no next date</span><div class="r"><strong>${noDate.length}</strong></div><span class="s">${noDate.slice(0, 4).map(c => esc(c.name)).join(', ')}${noDate.length > 4 ? '…' : ''}</span></div>
            <div class="li"><span class="t">Positive this period, no meeting yet</span><div class="r"><strong>${cos.filter(c => ['opportunity', 'opp_rating'].includes(c.stage) && !c.meeting_date && inP.some(a => a.company_id === c.id)).length}</strong></div><span class="s">Funding or rating opportunity, meeting not fixed</span></div>
          </div><div class="pb"><a class="btn sm" href="#followups">Open follow-ups</a></div></section>
        <section class="panel"><div class="ph"><h2>Meetings in the next 7 days</h2><span class="muted small">${mtgs.length}</span></div>
          <div class="pb flush list">${mtgs.length ? mtgs.map(c => `<div class="li"><span class="t" data-act="open" data-id="${c.id}">${esc(c.name)}</span><div class="r">${dueHTML(c.meeting_date, c.meeting_time)}</div><span class="s">${esc([primaryContact(c)?.name, owner(c) ? 'fixed by ' + firstName(personName(owner(c))) : ''].filter(Boolean).join(' · '))}</span></div>`).join('') : '<div class="empty"><span>No meetings fixed for the next 7 days.</span></div>'}</div></section>
      </div>
      <section class="panel"><div class="ph"><h2>Latest calls</h2><a class="btn sm ghost" href="#calls">Call log</a></div>
        <div class="pb flush list">${recent.length ? recent.map(a => { const c = S.companies.get(a.company_id); return `<div class="li"><span class="t" data-act="open" data-id="${a.company_id}">${esc(c?.name || 'Company')}</span><div class="r">${chip(a.outcome)}</div><span class="s"><i style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${tone(a.by_id)};margin-right:5px"></i>${esc(firstName(byName(a)))} · ${a.call_date === t ? timeOf(a) : esc(fShort(a.call_date))}${a.person ? ' · ' + esc(a.person) : ''}</span>${a.remarks ? `<div class="rem">${esc(a.remarks)}</div>` : ''}</div>`; }).join('') : '<div class="empty"><span>No calls yet.</span></div>'}</div></section>
    </div>`;
}
function fuRow(c, last) {
  const p = primaryContact(c);
  return `<div class="li">
    <span class="t" data-act="open" data-id="${c.id}">${esc(c.name)}</span>
    <div class="r">${dueHTML(c.next_follow_up, c.next_follow_up_time)}
      <button class="btn sm" data-act="log" data-co="${c.id}">Log call</button>
      <button class="btn sm ghost" data-act="snooze" data-id="${c.id}" title="Move to next working day">+1 day</button>
      <button class="btn sm ghost" data-act="fudone" data-id="${c.id}" title="Clear this follow-up">Done</button></div>
    <span class="s">${isNet(c) ? catChip(catOf(c)) : stageChip(c.stage)} ${p ? esc(p.name) + (p.designation ? ', ' + esc(p.designation) : '') : ''} ${p?.phone ? phoneHTML(p.phone) : ''}</span>
    ${c.follow_up_note || last?.remarks ? `<div class="rem">${esc(c.follow_up_note || last.remarks)}</div>` : ''}
  </div>`;
}

/* ---------- Call log ---------- */
function callRange() {
  const u = UI.calls, t = today();
  if (u.range === 'today') return [t, t];
  if (u.range === 'week') return [weekStart(t), addDays(weekStart(t), 6)];
  if (u.range === 'lastweek') { const s = addDays(weekStart(t), -7); return [s, addDays(s, 6)]; }
  if (u.range === 'month') return [monthStart(t), monthEnd(t)];
  if (u.range === 'custom') return [u.from || '0000-01-01', u.to || '9999-12-31'];
  return ['0000-01-01', '9999-12-31'];
}
function filteredCalls() {
  const [from, to] = callRange(); const u = UI.calls; const q = u.q.trim().toLowerCase();
  return [...S.acts.values()].filter(a => a.call_date >= from && a.call_date <= to
    && (!u.outcome || a.outcome === u.outcome)
    && (!u.by || byName(a) === u.by)
    && (!q || [S.companies.get(a.company_id)?.name, a.person, a.remarks, a.phone, a.designation].some(x => String(x || '').toLowerCase().includes(q))))
    .sort((a, b) => a.call_date.localeCompare(b.call_date) || String(a.created_at).localeCompare(String(b.created_at)));
}
function peopleNames() {
  const s = new Set([...S.profiles.values()].filter(p => p.active).map(p => p.full_name).filter(Boolean));
  for (const a of S.acts.values()) s.add(byName(a));
  s.delete('—'); return [...s].sort();
}
VIEWS.calls = {
  shell() {
    const u = UI.calls;
    const seg = [['today', 'Today'], ['week', 'This week'], ['lastweek', 'Last week'], ['month', 'This month'], ['all', 'All'], ['custom', 'Dates']];
    return `<div class="filters">
      <div class="seg" role="group" aria-label="Period">${seg.map(([k, l]) => `<button data-act="cr" data-k="${k}" class="${u.range === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <span id="cr-dates" ${u.range === 'custom' ? '' : 'hidden'} class="row"><input type="date" id="cr-from" value="${u.from}" aria-label="From"><input type="date" id="cr-to" value="${u.to}" aria-label="To"></span>
      <select id="cr-out" aria-label="Status"><option value="">All statuses</option>${OUTCOMES.map(o => `<option value="${o.k}" ${u.outcome === o.k ? 'selected' : ''}>${o.label}</option>`).join('')}</select>
      <select id="cr-by" aria-label="Logged by"><option value="">Everyone</option>${peopleNames().map(n => `<option ${u.by === n ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
      <input type="search" id="cr-q" placeholder="Filter by company, person, remark" value="${esc(u.q)}" style="width:min(260px,100%)">
      <span class="spacer" style="flex:1"></span>
      ${isAdmin() ? '<button class="btn" data-act="export-calls">Export CSV</button>' : ''}
    </div><div id="vb" class="stack"></div>`;
  },
  wire() {
    const u = UI.calls;
    $('#cr-from').addEventListener('change', e => { u.from = e.target.value; this.body(); });
    $('#cr-to').addEventListener('change', e => { u.to = e.target.value; this.body(); });
    $('#cr-out').addEventListener('change', e => { u.outcome = e.target.value; this.body(); });
    $('#cr-by').addEventListener('change', e => { u.by = e.target.value; this.body(); });
    $('#cr-q').addEventListener('input', debounce(e => { u.q = e.target.value; this.body(); }, 150));
  },
  body() {
    const rows = filteredCalls();
    const n = k => rows.filter(a => a.outcome === k).length;
    const conn = rows.filter(a => !NOT_CONNECTED.has(a.outcome)).length;
    const days = new Map(); rows.forEach(a => { if (!days.has(a.call_date)) days.set(a.call_date, []); days.get(a.call_date).push(a); });
    let i = 0;
    $('#vb').innerHTML = `
      <div class="row small"><strong>${plural(rows.length, 'call')}</strong><span class="muted">·</span><span>${conn} connected</span><span class="muted">·</span><span>${n('callback')} call backs</span><span class="muted">·</span><span>${n('opportunity')} opportunities</span><span class="muted">·</span><span>${n('mtg_sched') + n('mtg_done')} meetings</span></div>
      <section class="panel"><div class="pb flush tablewrap">${rows.length ? `<table class="t">
        <thead><tr><th class="n">#</th><th>Company</th><th>Person</th><th>Designation</th><th>Contact number</th><th>Status</th><th>Remarks / next step</th><th>Follow-up</th><th>By</th></tr></thead>
        <tbody>${[...days.entries()].map(([d, list]) => `<tr class="day"><td colspan="9">${esc(fDay(d))} · ${plural(list.length, 'call')}</td></tr>` + list.map(a => {
          const c = S.companies.get(a.company_id); i++;
          return `<tr class="click" data-act="${canEditAct(a) ? 'editcall' : 'open'}" data-id="${canEditAct(a) ? a.id : a.company_id}">
            <td class="n muted">${i}</td><td class="co">${esc(c?.name || '—')}${isNet(c) ? `<div class="small muted">${esc(CAT[catOf(c)].label)}</div>` : ''}</td><td>${esc(a.person || '')}</td><td>${esc(a.designation || '')}</td>
            <td>${phoneHTML(a.phone)}</td><td>${chip(a.outcome)}</td><td class="rem">${esc(a.remarks || '')}${a.profile_shared ? `<div class="small muted">Profile shared ${esc(SHARED[a.profile_shared]?.toLowerCase() || '')}</div>` : ''}</td>
            <td>${a.follow_up ? `<span class="small">${esc(fShort(a.follow_up))}${a.follow_up_time ? ', ' + esc(a.follow_up_time) : ''}</span>` : ''}</td><td class="small">${esc(byName(a))}</td></tr>`;
        }).join('')).join('')}</tbody></table>`
        : `<div class="empty"><strong>No calls in this period</strong><span>Change the period above, or log a call.</span></div>`}</div></section>`;
  },
};

/* ---------- Pipeline ---------- */
VIEWS.pipeline = {
  shell() {
    return `<div class="filters"><input type="search" id="pl-q" placeholder="Filter companies" value="${esc(UI.pipeline.q)}" style="width:min(280px,100%)">
      <span class="muted small">Drag a card to another column to change its stage. Tap a card for details.</span></div><div id="vb"></div>`;
  },
  wire() { $('#pl-q').addEventListener('input', debounce(e => { UI.pipeline.q = e.target.value; this.body(); }, 150)); },
  body() {
    const q = UI.pipeline.q.trim().toLowerCase(); const la = lastActsMap();
    const cos = [...S.companies.values()].filter(c => !isNet(c) && (!q || c.name.toLowerCase().includes(q)));
    const by = k => cos.filter(c => (c.stage || 'new') === k).sort((a, b) => String(la.get(b.id)?.call_date || b.created_at).localeCompare(String(la.get(a.id)?.call_date || a.created_at)));
    const card = c => { const last = la.get(c.id); const p = primaryContact(c);
      return `<div class="card" draggable="true" data-drag="${c.id}" data-act="open" data-id="${c.id}">
        <div class="nm">${esc(c.name)}</div>
        <div class="meta"><span>${esc(p?.name || '')}</span>${c.next_follow_up ? dueHTML(c.next_follow_up, c.next_follow_up_time) : ''}</div>
        ${c.requirement ? `<div class="meta"><span class="chip plain tone-grey">${esc(c.requirement)}${c.amount_cr ? ' · ₹' + esc(c.amount_cr) + ' Cr' : ''}</span></div>` : ''}
        ${last?.remarks ? `<div class="last">${esc(last.remarks)}</div>` : ''}</div>`; };
    const open = STAGES.filter(s => !s.closed);
    const closed = STAGES.filter(s => s.closed);
    $('#vb').innerHTML = `<div class="board">${open.map(s => { const l = by(s.k);
      return `<div class="lane" data-drop="${s.k}"><div class="lh">${stageChip(s.k)}<span class="muted small num">${l.length}</span></div><div class="cards">${l.map(card).join('')}</div></div>`; }).join('')}
      <div class="lane">${closed.map(s => { const l = by(s.k);
        return `<div class="sublane" data-drop="${s.k}"><div class="lh">${stageChip(s.k)}<span class="muted small num">${l.length}</span></div><div class="cards">${l.slice(0, 30).map(card).join('')}${l.length > 30 ? `<div class="small muted">+${l.length - 30} more in Companies</div>` : ''}</div></div>`; }).join('')}</div>
    </div>`;
    $$('[data-drag]').forEach(el => el.addEventListener('dragstart', e => { e.dataTransfer.setData('text/plain', el.dataset.drag); e.dataTransfer.effectAllowed = 'move'; }));
    $$('[data-drop]').forEach(el => {
      el.addEventListener('dragover', e => { e.preventDefault(); el.classList.add('drop'); });
      el.addEventListener('dragleave', () => el.classList.remove('drop'));
      el.addEventListener('drop', async e => {
        e.preventDefault(); el.classList.remove('drop');
        const id = e.dataTransfer.getData('text/plain'); const c = S.companies.get(id);
        if (!c || c.stage === el.dataset.drop) return;
        try { await patchCompany(id, { stage: el.dataset.drop }); toast(`${c.name} moved to ${STG[el.dataset.drop].label}`); } catch (err) { fail(err); }
      });
    });
  },
};

/* ---------- Companies ---------- */
VIEWS.companies = {
  shell() {
    const u = UI.companies;
    return `<div class="filters">
      <input type="search" id="co-q" placeholder="Filter by name, person, city" value="${esc(u.q)}" style="width:min(260px,100%)">
      <select id="co-stage" aria-label="Stage"><option value="">All stages</option>${STAGES.map(s => `<option value="${s.k}" ${u.stage === s.k ? 'selected' : ''}>${s.label}</option>`).join('')}</select>
      <select id="co-src" aria-label="Source"><option value="">All sources</option>${SOURCES.map(s => `<option ${u.source === s ? 'selected' : ''}>${s}</option>`).join('')}</select>
      <select id="co-sort" aria-label="Sort"><option value="recent">Recently contacted</option><option value="name">Name A–Z</option><option value="due">Next follow-up</option><option value="calls">Most calls</option></select>
      <span style="flex:1"></span>
      ${isAdmin() ? '<button class="btn" data-act="export-cos">Export CSV</button>' : ''}
      <button class="btn" data-act="newco">${ICON.plus}Add company</button>
    </div><div id="vb"></div>`;
  },
  wire() {
    const u = UI.companies;
    $('#co-sort').value = u.sort;
    $('#co-q').addEventListener('input', debounce(e => { u.q = e.target.value; this.body(); }, 150));
    $('#co-stage').addEventListener('change', e => { u.stage = e.target.value; this.body(); });
    $('#co-src').addEventListener('change', e => { u.source = e.target.value; this.body(); });
    $('#co-sort').addEventListener('change', e => { u.sort = e.target.value; this.body(); });
  },
  body() {
    const u = UI.companies; const q = u.q.trim().toLowerCase();
    const la = lastActsMap(); const cc = callCount();
    let rows = [...S.companies.values()].filter(c => !isNet(c) && (!u.stage || c.stage === u.stage) && (!u.source || c.source === u.source)
      && (!q || [c.name, c.city, c.sector, ...(c.contacts || []).map(p => p.name + ' ' + p.phone)].some(x => String(x || '').toLowerCase().includes(q))));
    const key = c => la.get(c.id)?.call_date || String(c.created_at).slice(0, 10);
    if (u.sort === 'name') rows.sort((a, b) => a.name.localeCompare(b.name));
    else if (u.sort === 'due') rows.sort((a, b) => (a.next_follow_up || '9999').localeCompare(b.next_follow_up || '9999'));
    else if (u.sort === 'calls') rows.sort((a, b) => (cc.get(b.id) || 0) - (cc.get(a.id) || 0));
    else rows.sort((a, b) => key(b).localeCompare(key(a)));
    $('#vb').innerHTML = `<section class="panel"><div class="ph"><span class="small"><strong>${plural(rows.length, 'company', 'companies')}</strong></span></div><div class="pb flush tablewrap">${rows.length ? `<table class="t">
      <thead><tr><th>Company</th><th>Stage</th><th>Contact</th><th>Requirement</th><th>Last call</th><th>Next follow-up</th><th class="n">Calls</th><th>Source</th></tr></thead>
      <tbody>${rows.map(c => { const l = la.get(c.id); const p = primaryContact(c);
        return `<tr class="click" data-act="open" data-id="${c.id}"><td class="co">${esc(c.name)}${c.city ? `<div class="small muted">${esc(c.city)}</div>` : ''}</td><td>${stageChip(c.stage)}</td>
          <td>${esc(p?.name || '')}${p?.designation ? `<div class="small muted">${esc(p.designation)}</div>` : ''}${(c.contacts || []).filter(x => x.name || x.phone).length > 1 ? `<div class="small muted">+${(c.contacts || []).filter(x => x.name || x.phone).length - 1} more</div>` : ''}</td>
          <td>${esc(c.requirement || '')}${c.amount_cr ? `<div class="small muted">₹${esc(c.amount_cr)} Cr</div>` : ''}</td>
          <td>${l ? `<span class="small">${esc(fShort(l.call_date))}</span><div>${chip(l.outcome)}</div>` : '<span class="small muted">Not called</span>'}</td>
          <td>${dueHTML(c.next_follow_up, c.next_follow_up_time)}</td><td class="n">${cc.get(c.id) || 0}</td><td class="small">${esc(c.source || '')}</td></tr>`; }).join('')}</tbody></table>`
      : `<div class="empty"><strong>No companies match</strong><span>Clear the filters, or add a company.</span></div>`}</div></section>`;
  },
};


/* ---------- Banks & network ---------- */
VIEWS.network = {
  shell() {
    const u = UI.network;
    return `<p class="muted" style="margin:0">Banks, NBFCs, consultants, CA firms and DSAs you speak to. Calls here count in your daily calls and reports, but these names stay out of Companies and Pipeline.</p>
      <div class="filters">
        <div class="seg" role="group" aria-label="Type">${[['', 'All'], ...CATS.filter(x => x.k !== 'client').map(x => [x.k, x.label])].map(([k, l]) => `<button data-act="netcat" data-k="${k}" class="${u.cat === k ? 'on' : ''}">${l}</button>`).join('')}</div>
        <select id="nw-st" aria-label="Called or not" style="width:auto"><option value="">All</option><option value="new">Not called yet</option><option value="called">Called</option></select>
        <input type="search" id="nw-q" placeholder="Filter by name, person, city" value="${esc(u.q)}" style="width:min(240px,100%)">
        <span style="flex:1"></span>
        <button class="btn" data-act="newco" data-cat="bank">${ICON.plus}Add bank / consultant</button>
        <button class="btn primary" data-act="netlog">${ICON.plus}Log a call</button>
      </div><div id="vb"></div>`;
  },
  wire() { $('#nw-q').addEventListener('input', debounce(e => { UI.network.q = e.target.value; this.body(); }, 150));
    $('#nw-st').value = UI.network.st || ''; $('#nw-st').addEventListener('change', e => { UI.network.st = e.target.value; this.body(); }); },
  body() {
    const u = UI.network; const q = u.q.trim().toLowerCase(); const la = lastActsMap(); const cc = callCount();
    const kept = keptClient();
    const sugg = [...S.companies.values()].filter(c => !isNet(c) && !kept.has(c.id) && guessCat(c.name))
      .sort((a, b) => a.name.localeCompare(b.name));
    const warn = S.hasCategory === false ? `<div class="banner" style="margin-bottom:14px">The database is missing one update, so bank / consultant / CA types are not being saved and these names are going to Companies. ${isAdmin() ? 'Run <code>supabase/05_banks_network.sql</code> in the Supabase SQL Editor, then refresh this page.' : 'Please tell Vivek.'}</div>` : '';
    const suggHTML = sugg.length ? `<section class="panel" style="margin-bottom:14px"><div class="ph"><div><h2>Found in Companies: ${plural(sugg.length, 'name')} that look like banks, CAs or consultants</h2>
        <div class="small muted" style="margin-top:2px">Check the type and click Move. Their calls and history move with them. Not listed? Open it from Companies and change Type at the top.</div></div>
        <button class="btn sm primary" data-act="netmoveall">Move all as shown</button></div>
      <div class="pb flush tablewrap"><table class="t"><tbody>${sugg.map(c => { const l = la.get(c.id); const g = guessCat(c.name);
        return `<tr><td class="co">${esc(c.name)}<div class="small muted">${l ? 'Last call ' + esc(fShort(l.call_date)) : 'No calls yet'} · ${plural(cc.get(c.id) || 0, 'call')}</div></td>
          <td style="width:200px"><select id="nm-${c.id}" style="width:auto">${CATS.filter(x => x.k !== 'client').map(x => `<option value="${x.k}" ${g === x.k ? 'selected' : ''}>${x.label}</option>`).join('')}</select></td>
          <td class="n" style="white-space:nowrap"><button class="btn sm" data-act="netmove" data-id="${c.id}">Move</button> <button class="btn sm ghost" data-act="netkeep" data-id="${c.id}">Keep in Companies</button></td></tr>`; }).join('')}</tbody></table></div></section>` : '';
    const rows = [...S.companies.values()].filter(c => isNet(c) && (!u.cat || catOf(c) === u.cat) && (!u.st || (u.st === 'new') === !la.get(c.id))
      && (!q || [c.name, c.city, ...(c.contacts || []).map(p => p.name + ' ' + p.phone)].some(x => String(x || '').toLowerCase().includes(q))))
      .sort((a, b) => String(la.get(b.id)?.call_date || b.created_at).localeCompare(String(la.get(a.id)?.call_date || a.created_at)));
    $('#vb').innerHTML = warn + suggHTML + `<section class="panel"><div class="ph"><span class="small"><strong>${plural(rows.length, 'contact')}</strong></span></div><div class="pb flush tablewrap">${rows.length ? `<table class="t">
      <thead><tr><th>Name</th><th>Type</th><th>Contact person</th><th>Last call</th><th>Next follow-up</th><th class="n">Calls</th></tr></thead>
      <tbody>${rows.map(c => { const l = la.get(c.id); const p = primaryContact(c); const more = (c.contacts || []).filter(x => x.name || x.phone).length - 1;
        return `<tr class="click" data-act="open" data-id="${c.id}"><td class="co">${esc(c.name)}${c.city ? `<div class="small muted">${esc(c.city)}</div>` : ''}</td><td>${catChip(catOf(c))}</td>
          <td>${esc(p?.name || '')}${p?.designation ? `<div class="small muted">${esc(p.designation)}</div>` : ''}${p?.phone ? `<div class="small">${phoneHTML(p.phone)}</div>` : ''}${more > 0 ? `<div class="small muted">+${more} more</div>` : ''}</td>
          <td>${l ? `<span class="small">${esc(fShort(l.call_date))}</span><div>${chip(l.outcome)}</div>` : '<span class="small muted">Not called</span>'}</td>
          <td>${dueHTML(c.next_follow_up, c.next_follow_up_time)}</td><td class="n">${cc.get(c.id) || 0}</td></tr>`; }).join('')}</tbody></table>`
      : `<div class="empty"><strong>No banks or consultants yet</strong><span>Click Log a call above after you speak to a banker, consultant or CA. Choose the type and it will be saved here.</span></div>`}</div></section>`;
  },
};

/* ---------- Follow-ups ---------- */
VIEWS.followups = {
  body() {
    const t = today(); const la = lastActsMap(); const wkEnd = addDays(t, 7);
    const cos = [...S.companies.values()];
    const withDate = cos.filter(c => c.next_follow_up).sort((a, b) => a.next_follow_up.localeCompare(b.next_follow_up) || String(a.next_follow_up_time || '').localeCompare(String(b.next_follow_up_time || '')));
    const groups = [
      ['Overdue', withDate.filter(c => c.next_follow_up < t)],
      ['Today', withDate.filter(c => c.next_follow_up === t)],
      ['Tomorrow', withDate.filter(c => c.next_follow_up === addDays(t, 1))],
      ['Next 7 days', withDate.filter(c => c.next_follow_up > addDays(t, 1) && c.next_follow_up <= wkEnd)],
      ['Later', withDate.filter(c => c.next_follow_up > wkEnd)],
    ];
    const noDate = cos.filter(c => !c.next_follow_up && ['callback', 'opportunity', 'opp_rating', 'mtg_done', 'docs', 'proposal', 'attempting'].includes(c.stage))
      .sort((a, b) => String(la.get(b.id)?.call_date || '').localeCompare(String(la.get(a.id)?.call_date || '')));
    const mtgs = cos.filter(c => c.meeting_date && c.meeting_date >= t).sort((a, b) => a.meeting_date.localeCompare(b.meeting_date));
    $('#view').innerHTML = `
      ${mtgs.length ? `<section class="panel"><div class="ph"><h2>Meetings</h2><span class="muted small">${plural(mtgs.length, 'meeting')} ahead</span></div><div class="pb flush list">${mtgs.map(c => `<div class="li"><span class="t" data-act="open" data-id="${c.id}">${esc(c.name)}</span><div class="r">${dueHTML(c.meeting_date, c.meeting_time)}</div><span class="s">${esc(primaryContact(c)?.name || '')}</span></div>`).join('')}</div></section>` : ''}
      <section class="panel"><div class="ph"><h2>Scheduled follow-ups</h2><span class="muted small">${plural(withDate.length, 'company', 'companies')}</span></div>
        <div class="pb flush">${withDate.length ? groups.filter(g => g[1].length).map(([h, l]) => `<div class="group-h"><span>${h}</span><span class="muted num">${l.length}</span></div><div class="list">${l.map(c => fuRow(c, la.get(c.id))).join('')}</div>`).join('')
          : `<div class="empty"><strong>No follow-ups scheduled</strong><span>Set a follow-up date when you log a call.</span></div>`}</div></section>
      <section class="panel"><div class="ph"><div><h2>Open leads with no follow-up date</h2><div class="small muted" style="margin-top:2px">Call backs and live leads where no date was fixed. Give each a date so it doesn't slip.</div></div><span class="muted small">${noDate.length}</span></div>
        <div class="pb flush list">${noDate.length ? noDate.map(c => { const l = la.get(c.id); const p = primaryContact(c);
          return `<div class="li"><span class="t" data-act="open" data-id="${c.id}">${esc(c.name)}</span>
            <div class="r"><button class="btn sm" data-act="log" data-co="${c.id}">Log call</button><button class="btn sm ghost" data-act="settom" data-id="${c.id}">Set for tomorrow</button></div>
            <span class="s">${isNet(c) ? catChip(catOf(c)) : stageChip(c.stage)} ${esc(p?.name || '')} ${l ? '· last call ' + esc(fShort(l.call_date)) : ''}</span>${l?.remarks ? `<div class="rem">${esc(l.remarks)}</div>` : ''}</div>`; }).join('')
          : '<div class="empty"><span>Every open lead has a date.</span></div>'}</div></section>`;
  },
};

/* ---------- Reports ---------- */
function repRange() {
  const r = UI.reports;
  if (r.mode === 'month') return [monthStart(r.anchor), monthEnd(r.anchor)];
  const s = weekStart(r.anchor); return [s, addDays(s, 6)];
}
const REP_COLS = [
  ['Calls', a => true], ['Connected', a => !NOT_CONNECTED.has(a.outcome)], ['Call back', a => a.outcome === 'callback'],
  ['Funding opp.', a => a.outcome === 'opportunity'], ['Rating opp.', a => a.outcome === 'opp_rating'], ['Mtg sched.', a => a.outcome === 'mtg_sched'], ['Mtg done', a => a.outcome === 'mtg_done'],
  ['Docs awaited', a => a.outcome === 'docs'], ['Proposal', a => a.outcome === 'proposal'], ['Mandate', a => a.outcome === 'won'],
  ['No req.', a => a.outcome === 'no_req'], ['Not interested', a => a.outcome === 'not_interested'], ['Not reached', a => NOT_CONNECTED.has(a.outcome)],
  ['Profile shared', a => !!a.profile_shared], ['Referral', a => a.outcome === 'referral'],
  ['Banks & network', a => isNet(S.companies.get(a.company_id))],
];
function reportData() {
  const [from, to] = repRange(); const by = UI.reports.by;
  const rows = [...S.acts.values()].filter(a => a.call_date >= from && a.call_date <= to && (!by || byName(a) === by));
  const days = []; for (let d = from; d <= to; d = addDays(d, 1)) if (isWorkday(d) || rows.some(a => a.call_date === d)) days.push(d);
  const wd = workdaysIn(from, to); const target = wd * (S.settings.daily_target || 10);
  return { from, to, rows, days, wd, target };
}
VIEWS.reports = {
  shell() {
    const r = UI.reports;
    return `<div class="filters">
      <div class="seg"><button data-act="rm" data-k="week" class="${r.mode === 'week' ? 'on' : ''}">Week</button><button data-act="rm" data-k="month" class="${r.mode === 'month' ? 'on' : ''}">Month</button></div>
      <button class="iconbtn" data-act="rp" data-k="-1" title="Previous">${ICON.left}</button><strong id="rp-label" class="num"></strong><button class="iconbtn" data-act="rp" data-k="1" title="Next">${ICON.right}</button>
      <button class="btn sm ghost" data-act="rp" data-k="0">Current</button>
      <select id="rp-by" aria-label="Person"><option value="">Whole team</option>${peopleNames().map(n => `<option ${r.by === n ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
      <span style="flex:1"></span><button class="btn" data-act="copysum">Copy summary for WhatsApp</button>
    </div><div id="vb" class="stack"></div>`;
  },
  wire() { $('#rp-by').addEventListener('change', e => { UI.reports.by = e.target.value; this.body(); }); },
  body() {
    const { from, to, rows, days, target } = reportData(); const tgt = S.settings.daily_target || 10;
    $('#rp-label').textContent = UI.reports.mode === 'month' ? fmt(from, { month: 'long', year: 'numeric' }) : `${fShort(from)} – ${fMed(addDays(from, 4))}`;
    const cnt = f => rows.filter(f).length;
    const conn = cnt(a => !NOT_CONNECTED.has(a.outcome)), pos = cnt(a => POSITIVE.has(a.outcome));
    const ms = cnt(a => a.outcome === 'mtg_sched'), md = cnt(a => a.outcome === 'mtg_done'), pw = cnt(a => ['proposal', 'won'].includes(a.outcome));
    const pctOf = (n, d) => d ? Math.round(n / d * 100) + '%' : '—';
    const maxDay = Math.max(tgt, ...days.map(d => rows.filter(a => a.call_date === d).length), 1);
    const la = lastActsMap();
    const watch = [...new Set(rows.filter(a => POSITIVE.has(a.outcome)).map(a => a.company_id))].map(id => S.companies.get(id)).filter(Boolean);
    const people = new Map(); rows.forEach(a => { const n = byName(a); people.set(n, [...(people.get(n) || []), a]); });
    $('#vb').innerHTML = `
      <div class="funnel">
        <div><span class="eyebrow">Calls</span><span class="v">${rows.length}</span><span class="p">Target ${target} · ${pctOf(rows.length, target)}${cnt(a => isNet(S.companies.get(a.company_id))) ? ` · ${cnt(a => isNet(S.companies.get(a.company_id)))} to banks & network` : ''}</span></div>
        <div><span class="eyebrow">Connected</span><span class="v">${conn}</span><span class="p">${pctOf(conn, rows.length)} of calls</span></div>
        <div><span class="eyebrow">Positive</span><span class="v">${pos}</span><span class="p">${pctOf(pos, conn)} of connected</span></div>
        <div><span class="eyebrow">Meetings fixed</span><span class="v">${ms}</span><span class="p">${pctOf(ms, conn)} of connected</span></div>
        <div><span class="eyebrow">Meetings done</span><span class="v">${md}</span><span class="p">in this period</span></div>
        <div><span class="eyebrow">Proposals · mandates</span><span class="v">${pw}</span><span class="p">${cnt(a => a.outcome === 'won')} mandates</span></div>
      </div>
      <section class="panel"><div class="ph"><h2>Calls per day</h2><span class="muted small">Dashed line: daily target of ${tgt}</span></div>
        <div class="pb"><div class="daychart">${days.map(d => { const n = rows.filter(a => a.call_date === d).length;
          return `<div class="col"><div class="b ${n >= tgt ? 'met' : ''}" style="height:${Math.round(n / maxDay * 110)}px"><span>${n}</span></div><span class="lbl">${UI.reports.mode === 'month' ? D(d).getDate() : DOW[dow(d)]}</span></div>`; }).join('')}
          <div class="target" style="bottom:${Math.round(tgt / maxDay * 110) + 24}px"><em>${tgt}</em></div></div></div></section>
      <section class="panel"><div class="ph"><h2>Day-wise summary</h2><span class="muted small">Same counts as the old Weekly Summary sheet</span></div>
        <div class="pb flush tablewrap"><table class="t"><thead><tr><th>Day</th>${REP_COLS.map(c => `<th class="n">${c[0]}</th>`).join('')}</tr></thead>
        <tbody>${days.map(d => { const dr = rows.filter(a => a.call_date === d); return `<tr><td class="num">${esc(fWk(d))}</td>${REP_COLS.map(c => `<td class="n">${dr.filter(c[1]).length || '<span class="muted">0</span>'}</td>`).join('')}</tr>`; }).join('')}
        <tr class="tot"><td>Total</td>${REP_COLS.map(c => `<td class="n">${rows.filter(c[1]).length}</td>`).join('')}</tr>
        <tr><td>Target (${tgt}/day)</td><td class="n">${target}</td><td colspan="${REP_COLS.length - 1}" class="small muted">${plural(reportData().wd, 'working day')}</td></tr>
        <tr><td>Achievement</td><td class="n"><strong>${pctOf(rows.length, target)}</strong></td><td colspan="${REP_COLS.length - 1}"></td></tr></tbody></table></div></section>
      <div class="cols">
        <section class="panel"><div class="ph"><h2>Positive leads this ${UI.reports.mode}</h2><span class="muted small">${watch.length}</span></div>
          <div class="pb flush list">${watch.length ? watch.map(c => { const l = la.get(c.id); return `<div class="li"><span class="t" data-act="open" data-id="${c.id}">${esc(c.name)}</span><div class="r">${stageChip(c.stage)}</div><span class="s">${c.next_follow_up ? 'Next: ' + dueHTML(c.next_follow_up, c.next_follow_up_time) : 'No follow-up date'}</span>${l?.remarks ? `<div class="rem">${esc(l.remarks)}</div>` : ''}</div>`; }).join('')
            : '<div class="empty"><span>No positive conversations in this period yet.</span></div>'}</div></section>
        <div class="stack">
          <section class="panel"><div class="ph"><h2>Outcome mix</h2></div><div class="pb bars">${OUTCOMES.map(o => { const n = cnt(a => a.outcome === o.k);
            return `<div class="bar tone-${o.tone}"><span>${o.label}</span><div class="track"><div class="fill" style="width:${rows.length ? n / rows.length * 100 : 0}%;background:var(--c)"></div></div><span class="n">${n}</span></div>`; }).join('')}</div></section>
          ${people.size > 1 ? `<section class="panel"><div class="ph"><h2>By person</h2></div><div class="pb flush tablewrap"><table class="t"><thead><tr><th>Person</th><th class="n">Calls</th><th class="n">Connected</th><th class="n">Positive</th><th class="n">Meetings</th></tr></thead><tbody>${[...people.entries()].map(([n, l]) => `<tr><td>${esc(n)}</td><td class="n">${l.length}</td><td class="n">${l.filter(a => !NOT_CONNECTED.has(a.outcome)).length}</td><td class="n">${l.filter(a => POSITIVE.has(a.outcome)).length}</td><td class="n">${l.filter(a => ['mtg_sched', 'mtg_done'].includes(a.outcome)).length}</td></tr>`).join('')}</tbody></table></div></section>` : ''}
        </div>
      </div>`;
  },
};
function summaryText() {
  const { from, to, rows, target } = reportData();
  const c = k => rows.filter(a => a.outcome === k).length;
  const label = UI.reports.mode === 'month' ? fmt(from, { month: 'long', year: 'numeric' }) : `${fShort(from)} to ${fMed(addDays(from, 4))}`;
  const t = today();
  const mt = [...S.companies.values()].filter(x => x.meeting_date && x.meeting_date >= t).sort((a, b) => a.meeting_date.localeCompare(b.meeting_date));
  const lines = [
    `*AAS BD update, ${label}*${UI.reports.by ? ' (' + UI.reports.by + ')' : ''}`,
    `Calls: ${rows.length} of ${target} target (${target ? Math.round(rows.length / target * 100) : 0}%)`,
    `Connected: ${rows.filter(a => !NOT_CONNECTED.has(a.outcome)).length}`,
    `Call backs: ${c('callback')}`,
    `Opportunities: ${c('opportunity')} funding, ${c('opp_rating')} rating`,
    `Meetings scheduled: ${c('mtg_sched')}, Meetings done: ${c('mtg_done')}`,
    `Proposals sent: ${c('proposal')}, Mandates: ${c('won')}`,
    `No requirement: ${c('no_req')}, Not interested: ${c('not_interested')}`,
    `Company profile shared: ${rows.filter(a => a.profile_shared).length}`,
  ];
  if (mt.length) { lines.push('', '*Upcoming meetings*'); mt.slice(0, 8).forEach(x => lines.push(`- ${x.name}, ${fShort(x.meeting_date)}${x.meeting_time ? ' ' + x.meeting_time : ''}`)); }
  return lines.join('\n');
}

/* ---------- Team (admin) ---------- */
VIEWS.team = {
  body() {
    const ps = [...S.profiles.values()].sort((a, b) => (b.role === 'admin') - (a.role === 'admin') || String(a.full_name).localeCompare(String(b.full_name)));
    $('#view').innerHTML = `
      <div class="row"><p class="muted" style="margin:0;flex:1;min-width:240px">Each person signs in with their own email and password. Admins can manage logins, settings and data, and delete records. Users log calls and work the pipeline.</p>
        <button class="btn primary" data-act="newuser">${ICON.plus}Add login</button></div>
      <section class="panel"><div class="pb flush tablewrap"><table class="t">
        <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Status</th><th class="n">Calls logged</th><th></th></tr></thead>
        <tbody>${ps.map(p => `<tr><td><strong>${esc(p.full_name || '—')}</strong>${p.id === meId() ? ' <span class="small muted">(you)</span>' : ''}</td><td>${esc(p.email || '')}</td>
          <td>${p.role === 'admin' ? '<span class="chip plain tone-indigo">Admin</span>' : '<span class="chip plain tone-grey">User</span>'}</td>
          <td>${p.active ? '<span class="chip tone-green">Active</span>' : '<span class="chip tone-red">Switched off</span>'}</td>
          <td class="n">${[...S.acts.values()].filter(a => a.by_id === p.id).length}</td>
          <td class="n"><button class="btn sm" data-act="edituser" data-id="${p.id}">Manage</button></td></tr>`).join('')}</tbody></table></div></section>
      <p class="small muted">Lost password? Open Manage and set a new one, then share it with the person. They can change it after signing in.</p>`;
  },
};

/* ---------- Settings & data (admin) ---------- */
VIEWS.settings = {
  shell() {
    const s = S.settings;
    return `<div class="cols">
      <div class="stack">
        <section class="panel"><div class="ph"><h2>Targets and working days</h2></div><div class="pb stack" style="gap:14px">
          <label class="f">Daily call target<input type="number" min="1" max="200" id="st-target" value="${s.daily_target}" style="max-width:140px"></label>
          <div class="f" style="display:grid;gap:6px"><span class="small" style="font-weight:500">Working days</span><div class="row">${[1, 2, 3, 4, 5, 6, 0].map(d => `<label class="row small" style="gap:4px"><input type="checkbox" class="st-wd" value="${d}" ${(s.workdays || []).includes(d) ? 'checked' : ''}>${DOW[d]}</label>`).join('')}</div></div>
          <label class="f"><span>Holidays <span class="hint">One date per line (e.g. 10-11-2026). Not counted towards target.</span></span><textarea id="st-hol" rows="4">${(s.holidays || []).map(h => D(h).toLocaleDateString('en-GB').replace(/\//g, '-')).join('\n')}</textarea></label>
          <div><button class="btn primary" data-act="savesettings">Save settings</button></div>
        </div></section>
        <section class="panel"><div class="ph"><h2>Export</h2></div><div class="pb row">
          <button class="btn" data-act="export-calls-all">All calls (CSV)</button><button class="btn" data-act="export-cos">All companies (CSV)</button>
          <span class="small muted">Opens in Excel or Google Sheets.</span></div></section>
        <section class="panel"><div class="ph"><h2>Status guide</h2></div><div class="pb flush"><table class="t"><tbody>${OUTCOMES.map(o => `<tr><td>${chip(o.k)}</td><td class="small">${esc(GUIDE[o.k])}</td></tr>`).join('')}</tbody></table></div></section>
      </div>
      <section class="panel"><div class="ph"><h2>Import from Google Sheets</h2></div><div class="pb stack" style="gap:12px">
        <div class="seg"><button data-act="impmode" data-k="calls" class="on">Call log</button><button data-act="impmode" data-k="leads">Lead list</button></div>
        <p class="small muted" id="imp-help" style="margin:0"></p>
        <label class="f">Paste rows here, including the header row<textarea id="imp-text" rows="9" placeholder="Select the cells in Google Sheets, copy, and paste here"></textarea></label>
        <label class="f" id="imp-by-wrap">Logged by<select id="imp-by">${peopleNames().map(n => `<option>${esc(n)}</option>`).join('')}</select></label>
        <div class="row"><button class="btn" data-act="imppreview">Check rows</button><button class="btn primary" data-act="impgo" id="imp-go" disabled>Import</button></div>
        <div id="imp-out"></div>
      </div></section>
    </div>`;
  },
  wire() { setImpMode('calls'); },
  body() { /* static form; nothing live to refresh */ },
};
let IMP = { mode: 'calls', parsed: null };
function setImpMode(m) {
  IMP = { mode: m, parsed: null };
  $$('[data-act="impmode"]').forEach(b => b.classList.toggle('on', b.dataset.k === m));
  $('#imp-help').textContent = m === 'calls'
    ? 'Columns read: Date, Name of Company, Name of Person, Designation, Contact Number, Status Update, Remarks. Day-header rows and blank rows are skipped. Calls already in the CRM are skipped.'
    : 'Columns read: Company, Person, Designation, Phone, City, Sector, Source. Each company is added as a New lead. Companies already in the CRM are skipped.';
  $('#imp-by-wrap').hidden = m !== 'calls';
  $('#imp-out').innerHTML = ''; $('#imp-go').disabled = true;
}


/* ================= Leads ================= */
const LEAD_POSITIVE = new Set(['opportunity', 'opp_rating', 'mtg_sched', 'mtg_done', 'docs', 'proposal', 'won']);
function coByNorm() { const m = new Map(); for (const c of S.companies.values()) m.set(norm(c.name), c); return m; }
function leadCompany(l, idx) { if (!l) return null; return (l.company_id && S.companies.get(l.company_id)) || (idx || coByNorm()).get(norm(l.name)) || null; }
function leadState(l, idx) {
  const b = S.batches.get(l.batch_id); const since = b?.provided_on || '0000-00-00';
  const c = leadCompany(l, idx);
  const acts = c ? actsFor(c.id).filter(a => a.call_date >= since) : [];
  if (l.dropped) return { k: 'dropped', c, acts };
  if (!acts.length) return { k: 'new', c, acts };
  const last = acts[0], first = acts[acts.length - 1];
  return { k: LEAD_POSITIVE.has(last.outcome) ? 'positive' : 'called', c, acts, last, first };
}
// leads from a list that went to Banks & network are kept as records but not shown or counted in Leads
const leadIsNet = (l, idx) => isNet(leadCompany(l, idx));
function batchStats(bid, idx) {
  const all = [...S.leads.values()].filter(l => l.batch_id === bid);
  const ls = all.filter(l => !leadIsNet(l, idx));
  const st = { total: ls.length, new: 0, called: 0, positive: 0, dropped: 0, net: all.length - ls.length };
  ls.forEach(l => { const k = leadState(l, idx).k; st[k]++; });
  st.reached = st.called + st.positive;
  st.open = st.total - st.dropped;
  return st;
}
// Users see only the lists shared with them; the admin sees all, or one person's with the "Lists of" filter.
const callers = () => [...S.profiles.values()].filter(p => p.active !== false && p.role !== 'admin').sort((a, b) => String(a.full_name).localeCompare(String(b.full_name)));
// people a list can be shared with (admins always see every list, so they are not listed)
const sharable = () => callers();
// who can see a list: lead_batches.visible_to (any number of people; empty = hidden from team).
// Before 08_list_sharing.sql is run, fall back to the single assigned_to (null = everyone).
const visTo = b => Array.isArray(b.visible_to) ? b.visible_to
  : b.assigned_to ? (S.profiles.get(b.assigned_to)?.role === 'admin' ? [] : [b.assigned_to]) : callers().map(p => p.id);
const visNames = b => { const v = visTo(b).filter(id => S.profiles.has(id)); return v.length ? v.map(id => firstName(personName(id))).join(', ') : ''; };
const canSeeBatch = b => isAdmin() ? (!UI.leads.who || (UI.leads.who === 'none' ? !visTo(b).length : visTo(b).includes(UI.leads.who))) : visTo(b).includes(meId());
async function saveVis(id, arr) {
  arr = [...new Set(arr.filter(Boolean))];
  const row = { visible_to: arr, assigned_to: arr[0] || meId() };
  let { data, error } = await sb.from('lead_batches').update(row).eq('id', id).select().single();
  if (error && /visible_to/.test(error.message || '')) {
    if (arr.length > 1) throw new Error('To show a list to more than one person, run supabase/08_list_sharing.sql in Supabase first.');
    ({ data, error } = await sb.from('lead_batches').update({ assigned_to: row.assigned_to }).eq('id', id).select().single());
  }
  if (error) throw error;
  S.batches.set(id, data); return data;
}
const visBoxes = (name, cur) => sharable().map(p => `<label class="row" style="gap:5px;flex-wrap:nowrap"><input type="checkbox" name="${name}" value="${p.id}" ${cur.includes(p.id) ? 'checked' : ''}>${esc(p.full_name || p.email)}</label>`).join('')
  + [...S.profiles.values()].filter(p => p.active !== false && p.role === 'admin' && p.id !== meId()).map(p => `<label class="row muted" style="gap:5px;flex-wrap:nowrap" title="Admins see every list. To choose for ${esc(firstName(p.full_name))}, make her or him a User in Team logins."><input type="checkbox" checked disabled>${esc(p.full_name || p.email)} (admin, always sees)</label>`).join('');
const sortedBatchesAll = () => [...S.batches.values()].sort((a, b) => String(b.provided_on).localeCompare(String(a.provided_on)) || String(b.created_at).localeCompare(String(a.created_at)));
const sortedBatches = () => [...S.batches.values()].filter(canSeeBatch).sort((a, b) => String(b.provided_on).localeCompare(String(a.provided_on)) || String(b.created_at).localeCompare(String(a.created_at)));
const ago = d => { const n = diffDays(d, today()); return n <= 0 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`; };
const priChip = p => p ? `<span class="pri pri-${esc(String(p).toUpperCase())}" title="Priority ${esc(p)}">${esc(p)}</span>` : '';
const crore = v => (v === null || v === undefined || v === '') ? '' : `₹${Number(v).toLocaleString('en-IN', { maximumFractionDigits: 2 })} Cr`;
function leadStatusHTML(st, small = true) {
  if (st.k === 'dropped') return '<span class="chip plain tone-grey">Not relevant</span>';
  if (st.k === 'new') return '<span class="chip plain tone-grey">Not called</span>';
  return `${chip(st.last.outcome)}${small ? `<div class="small muted">${plural(st.acts.length, 'call')} · last ${esc(fShort(st.last.call_date))}</div>` : ''}`;
}
async function patchLead(id, patch) {
  const { data, error } = await sb.from('leads').update(patch).eq('id', id).select().single();
  if (error) throw error;
  S.leads.set(data.id, data); scheduleRender(); return data;
}
async function ensureLeadCompany(l) {
  let c = leadCompany(l);
  if (!c) {
    const lenders = [...new Set((l.facilities || []).map(f => f.lender).filter(Boolean))].join(', ');
    const notes = [l.trigger_note && ('Lead: ' + l.trigger_note), l.aas_solution && ('AAS angle: ' + l.aas_solution),
      l.project && ('Project: ' + l.project + (l.project_cr ? ` (${crore(l.project_cr)}${l.project_stage ? ', ' + l.project_stage : ''})` : '')),
      l.notes && ('Remarks from the leads list:\n' + l.notes)].filter(Boolean).join('\n');
    c = await saveCompany({ id: uuid(), name: l.name, stage: 'new', source: 'Project leads', website: l.website || null, sector: l.industry || null,
      city: l.location || null, banks: lenders || null, notes: notes || null, contacts: (l.contacts || []).filter(p => p.name || p.phone) });
  }
  if (l.company_id !== c.id) await patchLead(l.id, { company_id: c.id });
  return c;
}
function leadsTodayPanel() {
  const bs = sortedBatches(); const idx = coByNorm(); const b = bs.find(x => batchStats(x.id, idx).open) || bs[0]; if (!b) return '';
  const st = batchStats(b.id, idx);
  const pct = st.open ? Math.round(st.reached / st.open * 100) : 0;
  return `<section class="panel"><div class="ph"><h2>Leads</h2><a class="btn sm" href="#leads">Open leads</a></div>
    <div class="pb stack" style="gap:6px"><div><strong>${esc(b.name)}</strong> <span class="small muted">· given ${esc(fShort(b.provided_on))}, ${ago(b.provided_on)}</span></div>
    <div class="small">${st.reached} of ${st.open} called · <strong>${st.new} not called yet</strong>${st.positive ? ` · ${st.positive} positive` : ''}</div>
    <div class="meter"><i style="width:${pct}%"></i></div></div></section>`;
}
VIEWS.leads = {
  shell() {
    const u = UI.leads;
    return `<div id="lb"></div>
      <div class="filters">
        <div class="seg" role="group" aria-label="Priority">${[['', 'All'], ['A', 'A'], ['B', 'B'], ['C', 'C']].map(([k, l]) => `<button data-act="lpri" data-k="${k}" class="${u.pri === k ? 'on' : ''}">${k ? 'Priority ' + l : l}</button>`).join('')}</div>
        ${isAdmin() && callers().length ? `<select id="ld-who" aria-label="Lists of" style="width:auto"><option value="">Lists of: everyone</option>${callers().map(p => `<option value="${p.id}">Lists of: ${esc(p.full_name || p.email)}</option>`).join('')}<option value="none">Hidden lists (only admins)</option></select>` : ''}
        <select id="ld-st" aria-label="Status"><option value="new">To call (not called yet)</option><option value="called">Called (now in Companies)</option><option value="positive">Positive only</option><option value="">All leads</option><option value="dropped">Not relevant</option></select>
        <input type="search" id="ld-q" placeholder="Filter by company, place, person" value="${esc(u.q)}" style="width:min(260px,100%)">
        <span style="flex:1"></span>
        ${isAdmin() ? `<button class="btn primary" data-act="uploadleads">${ICON.plus}Upload leads Excel</button>` : ''}
      </div><div id="vb"></div>`;
  },
  wire() {
    $('#ld-st').value = UI.leads.status;
    const w = $('#ld-who'); if (w) { w.value = UI.leads.who; w.addEventListener('change', e => { UI.leads.who = e.target.value; UI.leads.batch = ''; this.body(); updateCounts(); }); }
    $('#ld-st').addEventListener('change', e => { UI.leads.status = e.target.value; this.body(); });
    $('#ld-q').addEventListener('input', debounce(e => { UI.leads.q = e.target.value; this.body(); }, 150));
  },
  body() {
    const u = UI.leads; const idx = coByNorm();
    const bs = sortedBatches();
    if (S.leadsMissing) {
      $('#lb').innerHTML = ''; $('#vb').innerHTML = `<div class="banner">The Leads section isn't set up in the database yet. ${isAdmin() ? 'Run <code>supabase/03_leads.sql</code> in the Supabase SQL Editor, then refresh.' : 'Please tell Vivek.'}</div>`; return;
    }
    const needSql = isAdmin() && S.batches.size && ![...S.batches.values()].some(b => 'assigned_to' in b || Array.isArray(b.visible_to))
      ? `<div class="banner" style="margin-bottom:14px">Lists can't be given to one person yet, so everyone sees every list. Run <code>supabase/06_lead_owner.sql</code> in the Supabase SQL Editor, then refresh.</div>` : '';
    if (!bs.length) {
      $('#lb').innerHTML = needSql;
      $('#vb').innerHTML = `<section class="panel"><div class="empty"><strong>${S.batches.size && UI.leads.who ? 'No lists for this person' : 'No leads yet'}</strong><span>${isAdmin() ? 'Upload a leads Excel and it will show here as a batch, with the date it was given.' : 'When Vivek uploads a leads list, it will show here.'}</span>${isAdmin() ? `<button class="btn primary" data-act="uploadleads">${ICON.plus}Upload leads Excel</button>` : ''}</div></section>`;
      return;
    }
    if (!u.batch || !S.batches.has(u.batch)) u.batch = bs[0].id;
    $('#lb').innerHTML = needSql + `<div class="batches">${bs.map(b => { const st = batchStats(b.id, idx); const pct = st.open ? Math.round(st.reached / st.open * 100) : 0;
      return `<button class="batch ${b.id === u.batch ? 'on' : ''}" data-act="batch" data-id="${b.id}">
        <span class="eyebrow">Given ${esc(fMed(b.provided_on))} · ${ago(b.provided_on)}${isAdmin() ? ` · ${visNames(b) ? 'For ' + esc(visNames(b)) : 'Hidden'}` : ''}</span>
        <strong>${esc(b.name)}</strong>
        <span class="small">${st.open || !st.net ? `${st.reached} of ${st.open} called · ${st.new} not called${st.positive ? ` · ${st.positive} positive` : ''}${st.dropped ? ` · ${st.dropped} not relevant` : ''}` : ''}${st.net ? `${st.open ? ' · ' : ''}${st.net} in Banks &amp; network` : ''}</span>
        <span class="meter"><i style="width:${pct}%"></i></span></button>`; }).join('')}</div>`;
    const b = S.batches.get(u.batch); const q = u.q.trim().toLowerCase();
    const bst = batchStats(b.id, idx);
    let rows = [...S.leads.values()].filter(l => l.batch_id === b.id && !leadIsNet(l, idx)).map(l => ({ l, st: leadState(l, idx) }));
    rows = rows.filter(({ l, st }) => (!u.pri || String(l.priority || '').toUpperCase() === u.pri)
      && (u.status ? (st.k === u.status || (u.status === 'called' && st.k === 'positive')) : st.k !== 'dropped')
      && (!q || [l.name, l.location, l.industry, l.project, ...(l.contacts || []).map(p => p.name + ' ' + p.phone)].some(x => String(x || '').toLowerCase().includes(q))));
    rows.sort((a, b2) => String(a.l.priority || 'Z').localeCompare(String(b2.l.priority || 'Z')) || (a.l.rank ?? 9999) - (b2.l.rank ?? 9999));
    const by = b.created_by ? personName(b.created_by) : '';
    $('#vb').innerHTML = `<section class="panel"><div class="ph"><div><h2>${esc(b.name)}</h2><div class="small muted" style="margin-top:2px">Given on ${esc(fDay(b.provided_on))}${by ? ' by ' + esc(by) : ''}${b.source_file ? ' · ' + esc(b.source_file) : ''}${b.notes ? ' · ' + esc(b.notes) : ''}</div>
      ${isAdmin() ? (() => { const v = visTo(b), hid = !v.length; let prev = []; try { prev = JSON.parse(localStorage.getItem('aas.prevVis.' + b.id) || '[]').filter(x => S.profiles.has(x)); } catch (e) {}
        return `<div class="row small" style="margin-top:8px;gap:10px;padding:7px 10px;border-radius:8px;background:${hid ? 'color-mix(in srgb, var(--t-red) 10%, transparent)' : 'color-mix(in srgb, var(--t-green) 10%, transparent)'}">
          <strong>${hid ? 'Hidden from team.' : 'Who can see it:'}</strong>
          <span class="row" style="gap:12px" data-visrow="${b.id}">${visBoxes('vis-' + b.id, v)}</span>
          ${hid ? (prev.length ? `<button class="btn sm" data-act="batchshow" data-id="${b.id}">Show again to ${esc(prev.map(x => firstName(personName(x))).join(', '))}</button>` : '<span class="muted">Tick a name to show it.</span>')
               : `<button class="btn sm danger" data-act="batchhide" data-id="${b.id}">Hide from everyone</button>`}</div>`; })() : ''}</div>
      <span class="row small"><strong>${plural(rows.length, 'lead')}</strong>${u.status !== 'dropped' && batchStats(b.id, idx).dropped ? `<button class="btn sm ghost" data-act="showdropped">Show ${batchStats(b.id, idx).dropped} not relevant</button>` : ''}${isAdmin() ? `<span><button class="btn sm ghost danger" data-act="delbatch-ask" data-id="${b.id}">Delete batch</button></span>` : ''}</span></div>
      ${bst.net && bst.total ? `<div class="note" style="margin:12px 16px 0">${plural(bst.net, 'name')} from this list ${bst.net === 1 ? 'is a bank, consultant or CA firm and is' : 'are banks, consultants or CA firms and are'} in <a href="#network">Banks &amp; network</a>.</div>` : ''}
      ${batchDupes(b.id).length ? `<div class="note warn row" style="margin:12px 16px 0;justify-content:space-between"><span>${plural(batchDupes(b.id).length, 'company is', 'companies are')} listed more than once in this batch.</span><button class="btn sm primary" data-act="mergedupes" data-id="${b.id}">Merge into one lead per company</button></div>` : ''}
      ${u.status === 'new' && batchStats(b.id, idx).reached ? `<div class="note" style="margin:12px 16px 0">${plural(batchStats(b.id, idx).reached, 'lead')} already called ${batchStats(b.id, idx).reached === 1 ? 'has' : 'have'} moved to Companies. <button class="btn sm" data-act="showcalled">See called leads</button></div>` : ''}
      <div class="pb flush tablewrap">${rows.length ? `<table class="t"><thead><tr><th class="n">#</th><th>Pri.</th><th>Company</th><th>Project</th><th>Contact</th><th>Status</th><th></th></tr></thead><tbody>
      ${rows.map(({ l, st }) => { const p = (l.contacts || []).find(x => x.phone) || (l.contacts || [])[0];
        return `<tr class="click" data-act="openlead" data-id="${l.id}"><td class="n muted">${esc(l.rank ?? '')}</td><td>${priChip(l.priority)}</td>
          <td class="co">${esc(l.name)}<div class="small muted">${esc([l.location, l.industry].filter(Boolean).join(' · '))}</div></td>
          <td>${l.project_cr ? `<strong class="num">${crore(l.project_cr)}</strong>` : ''}<div class="small muted">${esc(l.project_stage || '')}</div></td>
          <td>${p ? `${esc(p.name || '')}${p.designation ? `<div class="small muted">${esc(p.designation)}</div>` : ''}${p.phone ? `<div class="small">${phoneHTML(p.phone)}</div>` : '<div class="small muted">No number</div>'}${(l.contacts || []).length > 1 ? `<div class="small muted">+${(l.contacts || []).length - 1} more ${(l.contacts || []).length - 1 === 1 ? 'person' : 'persons'}</div>` : ''}` : '<span class="small muted">No contact</span>'}</td>
          <td>${leadStatusHTML(st)}</td>
          <td class="n">${st.k === 'dropped' ? '' : `<button class="btn sm" data-act="leadlog" data-id="${l.id}">Log call</button>`}</td></tr>`; }).join('')}
      </tbody></table>` : (!bst.total && bst.net ? `<div class="empty"><strong>This list had only banks, consultants and CA firms</strong><span>All ${bst.net} are in Banks &amp; network, where you can call them.</span><a class="btn primary" href="#network">Open Banks &amp; network</a></div>` : u.status === 'new' && !q && !u.pri ? '<div class="empty"><strong>All leads in this batch are called</strong><span>Well done. Called leads are in Companies, Pipeline and Follow-ups.</span></div>' : '<div class="empty"><strong>No leads match</strong><span>Change the filters above.</span></div>')}</div></section>`;
    const apply = async (id, arr, msg) => { try { await saveVis(id, arr); toast(msg); updateCounts(); this.body(); } catch (e) { fail(e); this.body(); } };
    $$('#vb [data-act="batchhide"]').forEach(btn => btn.addEventListener('click', e => { e.stopPropagation(); const id = btn.dataset.id;
      try { localStorage.setItem('aas.prevVis.' + id, JSON.stringify(visTo(S.batches.get(id)))); } catch (x) {}
      apply(id, [], 'List hidden. Only admins can see it now.'); }));
    $$('#vb [data-act="batchshow"]').forEach(btn => btn.addEventListener('click', e => { e.stopPropagation(); const id = btn.dataset.id; let prev = [];
      try { prev = JSON.parse(localStorage.getItem('aas.prevVis.' + id) || '[]').filter(x => S.profiles.has(x)); } catch (x) {}
      apply(id, prev, 'List visible again to ' + prev.map(x => firstName(personName(x))).join(', ')); }));
    $$('#vb [data-visrow] input:not(:disabled)').forEach(cb => cb.addEventListener('change', e => { e.stopPropagation(); const id = cb.closest('[data-visrow]').dataset.visrow;
      const arr = [...cb.closest('[data-visrow]').querySelectorAll('input:checked:not(:disabled)')].map(x => x.value);
      if (!arr.length) { try { localStorage.setItem('aas.prevVis.' + id, JSON.stringify(visTo(S.batches.get(id)))); } catch (x) {} }
      apply(id, arr, arr.length ? 'Visible to ' + arr.map(x => firstName(personName(x))).join(', ') : 'List hidden. Only admins can see it now.'); }));
  },
};
function openLead(id) { S.drawerId = null; S.leadId = id; renderLeadDrawer(); }
function renderLeadDrawer() {
  const l = S.leads.get(S.leadId); if (!l) { closeDrawer(); return; }
  const b = S.batches.get(l.batch_id); const st = leadState(l);
  let dr = $('#drawer');
  if (!dr) { $('#layer').insertAdjacentHTML('beforeend', '<div class="scrim" id="drawer-scrim" data-act="closedrawer"></div><aside class="drawer" id="drawer" role="dialog" aria-modal="true"></aside>'); dr = $('#drawer'); }
  const kv = (k, v) => v === null || v === undefined || v === '' ? '' : `<dt>${k}</dt><dd>${v}</dd>`;
  const fac = l.facilities || [];
  const facTot = fac.reduce((s2, f) => s2 + (Number(f.cr) || 0), 0);
  dr.innerHTML = `<div class="dh">
      <div class="row" style="justify-content:space-between;align-items:flex-start;flex-wrap:nowrap"><div style="min-width:0"><div class="eyebrow">${l.priority ? 'Priority ' + esc(l.priority) + ' lead · ' : 'Lead · '}${esc(b?.name || '')}</div><h2 style="font-size:20px;margin-top:2px">${esc(l.name)}</h2></div>
        <button class="iconbtn" data-act="closedrawer" title="Close">${ICON.close}</button></div>
      <div class="row">
        ${st.k === 'dropped' ? `<button class="btn sm" data-act="leadrestore" data-id="${l.id}">Restore lead</button>` : `<button class="btn primary sm" data-act="leadlog" data-id="${l.id}">${ICON.plus}Log call</button>`}
        ${st.c ? `<button class="btn sm" data-act="leadco" data-id="${l.id}">Open company page</button>` : ''}
        ${st.k === 'dropped' ? '' : `<button class="btn sm ghost" data-act="leaddrop" data-id="${l.id}">Not relevant</button>`}
        <span id="ld-del"><button class="btn sm ghost danger" data-act="leaddel-ask" data-id="${l.id}">Delete lead</button></span>
      </div></div>
    <div class="db">
      <div class="followbox"><div><div class="eyebrow">Status</div><div style="margin-top:4px">${leadStatusHTML(st, false)}
        <span class="small muted">${st.k === 'new' ? `Given ${esc(fShort(b?.provided_on))}, ${ago(b?.provided_on)}. Not called yet.` : st.k === 'dropped' ? 'Marked not relevant.' : `${plural(st.acts.length, 'call')} since ${esc(fShort(b?.provided_on))}. First call ${esc(fShort(st.first.call_date))} (${diffDays(b.provided_on, st.first.call_date)} days after it was given).`}</span></div>
        ${st.last?.remarks ? `<div class="small" style="margin-top:6px">${esc(st.last.remarks)}</div>` : ''}</div></div>
      ${l.trigger_note ? `<section><h3 style="margin-bottom:4px">Why this lead</h3><p style="margin:0">${esc(l.trigger_note)}</p></section>` : ''}
      ${l.aas_solution ? `<section><h3 style="margin-bottom:4px">How AAS can help</h3><p style="margin:0">${esc(l.aas_solution)}</p></section>` : ''}
      <section><h3 style="margin-bottom:4px">Contacts</h3>${(l.contacts || []).length ? l.contacts.map(p => `<div class="contact"><div><strong>${esc(p.name || 'Unnamed')}</strong>${p.designation ? ` <span class="muted small">${esc(p.designation)}</span>` : ''}</div><div></div>
        <div class="small">${phoneHTML(p.phone)} ${p.email ? `<span class="phone"><span>${esc(p.email)}</span><button class="iconbtn" data-act="copy" data-text="${esc(p.email)}" title="Copy email">${ICON.copy}</button></span>` : ''}</div></div>`).join('') : '<p class="muted small">No contact given.</p>'}
        ${l.phone_gap ? `<div class="note warn" style="margin-top:6px">Number issue: ${esc(l.phone_gap)}</div>` : ''}</section>
      <section><h3 style="margin-bottom:8px">Project and company</h3><dl class="kv">
        ${kv('Project', esc(l.project))}${kv('Project size', crore(l.project_cr))}${kv('Project stage', esc(l.project_stage))}${kv('Rating', esc(l.rating))}
        ${kv('Turnover', crore(l.turnover_cr))}${kv('Bank limits', crore(l.bank_limits_cr))}${kv('Untied limits', crore(l.untied_cr))}
        ${kv('Ownership', esc(l.ownership))}${kv('Industry', esc(l.industry))}${kv('Location', esc(l.location))}
        ${kv('Website', l.website ? `<a href="${esc(/^https?:/.test(l.website) ? l.website : 'https://' + l.website)}" target="_blank" rel="noopener">${esc(l.website)}</a>` : '')}
        ${kv('MD / head', esc(l.md))}${kv('CFO', esc(l.cfo))}${kv('Remarks', l.notes ? `<span style="white-space:pre-wrap">${esc(l.notes)}</span>` : '')}
      </dl></section>
      ${fac.length ? `<section><h3 style="margin-bottom:6px">Existing bank facilities <span class="muted small">${crore(facTot)} total</span></h3><div class="tablewrap"><table class="t"><thead><tr><th>Facility</th><th class="n">₹ Cr</th><th>Lender</th><th>Status</th></tr></thead><tbody>
        ${fac.map(f => `<tr><td>${esc(f.facility || '')}</td><td class="n num">${esc(f.cr ?? '')}</td><td>${esc(f.lender || '')}</td><td class="small">${esc(f.status || '')}</td></tr>`).join('')}</tbody></table></div></section>` : ''}
    </div>`;
}

/* ---------- Upload leads Excel (admin) ---------- */
async function loadXLSX() {
  if (window.XLSX) return;
  await new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'; sc.onload = res; sc.onerror = () => rej(new Error('Could not load the Excel reader. Check your internet and try again.')); document.head.appendChild(sc); });
}
const hk = h => String(h ?? '').toLowerCase().replace(/₹/g, ' ').replace(/[^a-z0-9#]+/g, ' ').trim();
const cellStr = v => { if (v === null || v === undefined) return null; const t = String(v).trim(); return (!t || t === '-' || t === '—') ? null : t; };
const cellNum = v => { if (typeof v === 'number') return v; const t = cellStr(v); if (!t) return null; const n = parseFloat(t.replace(/,/g, '')); return isNaN(n) ? null : n; };
const NAME_HEADS = ['company', 'company name', 'name of company', 'name', 'firm name', 'name of firm', 'bank name', 'organisation', 'organisation name', 'organization', 'organization name'];
function headerIdx(rows) { return rows.findIndex(r => (r || []).some(c => NAME_HEADS.includes(hk(c)))); }
// "Type" column in a list -> where the name belongs. Only the Type column decides; names are never guessed here,
// because rated NBFCs and finance companies in a client list are clients.
function typeCat(t) {
  const v = ' ' + String(t || '').toLowerCase().replace(/[^a-z]+/g, ' ') + ' ';
  if (!v.trim()) return null;
  if (/ ca | ca firm|chartered|accountant/.test(v)) return 'ca';
  if (/ dsa |connector/.test(v)) return 'dsa';
  if (/bank| nbfc |lender| hfc |housing finance/.test(v)) return 'bank';
  if (/consult|advis|wealth|funding|syndicat|merchant bank/.test(v)) return 'consultant';
  if (/client|prospect|borrower|company|corporate client/.test(v)) return 'client';
  return 'other';
}
function colFinder(head) {
  const H = head.map(hk);
  // exact heading first, then "starts with", then the words anywhere in the heading
  // (so "Senior-most contact (with mobile)" is still found as the contact person)
  const has = (h, n) => (' ' + h + ' ').includes(' ' + n + ' ');
  return (...names) => { for (const n of names) { const i = H.indexOf(n); if (i >= 0) return i; } for (const n of names) { const i = H.findIndex(h => h.startsWith(n)); if (i >= 0) return i; } for (const n of names) { const i = H.findIndex(h => has(h, n)); if (i >= 0) return i; } return -1; };
}
const cellTxt = v => { const t = cellStr(v); return (t === null || t === '0') ? null : t; };
function fmtPhone(v) {
  const t = cellStr(v); if (!t) return '';
  return t.split(/\s*[\/,;]\s*/).filter(Boolean).map(p => {
    const d = p.replace(/\D/g, '');
    if (/^91[6-9]\d{9}$/.test(d)) return `+91 ${d.slice(2, 7)} ${d.slice(7)}`;
    if (/^[6-9]\d{9}$/.test(d)) return `${d.slice(0, 5)} ${d.slice(5)}`;
    return p;
  }).join(' / ');
}
const titleName = s => /[a-z]/.test(s) ? s : s.toLowerCase().replace(/\b([a-z])/g, m => m.toUpperCase());
function parseLeadsWorkbook(wb) {
  const mains = []; let facs = null, gaps = null;
  for (const name of wb.SheetNames) {
    const rows = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, defval: null, raw: true });
    const hi = headerIdx(rows); if (hi < 0) continue;
    const H = rows[hi].map(hk);
    const sheet = { name, head: rows[hi], rows: rows.slice(hi + 1) };
    if (H.includes('facility') && H.includes('lender')) facs = facs || sheet;
    else if (H.includes('gap')) gaps = gaps || sheet;
    else mains.push(sheet);
  }
  if (!mains.length) throw new Error('No sheet with a “Company” column was found in this file.');
  const g = (r, i) => i >= 0 ? r[i] : null;
  const keyOf = (rank, name) => rank != null ? 'r' + rank : 'n' + norm(name);
  const facMap = new Map();
  if (facs) { const f = colFinder(facs.head); const F = { rank: f('#'), name: f('company'), fac: f('facility'), cr: f('cr', 'amount'), lender: f('lender', 'bank'), status: f('status') };
    facs.rows.forEach(r => { const nm = cellStr(g(r, F.name)); if (!nm) return; const item = { facility: cellStr(g(r, F.fac)), cr: cellNum(g(r, F.cr)), lender: cellStr(g(r, F.lender)), status: cellStr(g(r, F.status)) };
      [keyOf(cellNum(g(r, F.rank)), nm), 'n' + norm(nm)].forEach(k => { if (!facMap.has(k)) facMap.set(k, []); facMap.get(k).push(item); }); }); }
  const gapMap = new Map();
  if (gaps) { const f = colFinder(gaps.head); const G = { rank: f('#'), name: f('company'), gap: f('gap') };
    gaps.rows.forEach(r => { const nm = cellStr(g(r, G.name)); const gp = cellStr(g(r, G.gap)); if (!nm || !gp) return; gapMap.set(keyOf(cellNum(g(r, G.rank)), nm), gp); gapMap.set('n' + norm(nm), gp); }); }

  // One lead per company. Rows for the same company (e.g. one row per director) are merged:
  // each person becomes a contact, remarks are kept per person.
  const groups = new Map(); let rowCount = 0;
  const addContact = (L, p) => {
    if (!p.name && !p.phone) return;
    const ex = L.contacts.find(x => (p.name && norm(x.name) === norm(p.name)) || (!p.name && p.phone && x.phone === p.phone));
    if (!ex) { L.contacts.push(p); return; }
    if (p.phone && !String(ex.phone).includes(p.phone)) ex.phone = ex.phone ? `${ex.phone} / ${p.phone}` : p.phone;
    if (!ex.designation && p.designation) ex.designation = p.designation;
    if (!ex.email && p.email) ex.email = p.email;
  };
  mains.forEach((sh, si) => {
    const c = colFinder(sh.head); const H = sh.head.map(hk);
    const C = { rank: c('#', 's no', 'sr no', 'sl no'), pri: c('priority'), name: c(...NAME_HEADS), web: c('website'), type: H.findIndex(h => ['type', 'firm type', 'type of firm', 'category'].includes(h)), addr: H.includes('din') ? -1 : c('address'),
      own: c('ownership'), ind: c('industry', 'sector', 'nature of business'), loc: c('location', 'city'), proj: c('project', 'project name'), pcr: c('project cr', 'project size', 'project amount', 'project cost'),
      stage: c('stage', 'project stage', 'furthest stage', 'current stage'), upd: c('latest update', 'site update'), rating: c('rating', 'current rating'), rdate: c('last rating date', 'rating date'), agency: c('agency name', 'rating agency'), lim: c('bank limits cr', 'bank limits', 'loan size', 'rated amount'), untied: c('untied cr', 'untied'), turn: c('turnover cr', 'turnover'),
      md: c('md head', 'md'), cfo: c('cfo'), c1: c('contact 1', 'contact person', 'director name', 'name of person', 'person name', 'key person', 'promoter name', 'senior most contact', 'contact name', 'contact'), d1: c('designation 1', 'designation'),
      p1: c('phone 1', 'phone', 'mobile', 'contact number'), e1: c('email 1', 'email'), c2: c('contact 2'), d2: c('designation 2'), p2: c('phone 2'), e2: c('email 2'),
      trig: c('lead trigger', 'trigger', 'why this priority'), sol: c('aas solution', 'solution', 'products to pitch') };
    if (C.proj === C.pcr) C.proj = -1;
    // the person column must never be the phone column ("Contact number")
    if (C.c1 >= 0 && C.c1 === C.p1) C.c1 = H.findIndex((h, i) => i !== C.p1 && /\b(contact|person|director|promoter)\b/.test(h) && !/\b(number|no|mobile|phone|email)$/.test(h));
    // every "Remarks"/"Notes" column, plus unnamed columns at the end that hold text
    const lastNamed = H.reduce((m, h, i) => h ? i : m, -1);
    const remCols = H.map((h, i) => (/(^|\s)(remark|remarks|notes|comment|comments)(\s|$)/.test(h) || (!h && i > lastNamed)) ? i : -1).filter(i => i >= 0);
    sh.rows.forEach(r => {
      const name = cellStr(g(r, C.name)); if (!name) return;
      // skip totals / source notes typed under the list (only the company cell, maybe a count, is filled)
      if (!(r || []).some((v, i) => i !== C.name && i !== C.pcr && i !== C.rank && cellStr(v))) return;
      if (si === 0) rowCount++;
      const rank = cellNum(g(r, C.rank));
      const key = 'n' + norm(name);
      let L = groups.get(key);
      if (!L) {
        if (si > 0) return; // extra sheets only add to companies already in the main list
        const rating = [cellTxt(g(r, C.rating)), cellTxt(g(r, C.agency))].filter(Boolean); const rd = cellTxt(g(r, C.rdate)); if (rd && rating.length) rating[0] += ', ' + (/^\d{5}(\.\d+)?$/.test(rd) ? fShort(new Date(Date.UTC(1899, 11, 30) + Math.round(Number(rd)) * 864e5).toISOString().slice(0, 10)) : rd);
        L = { rank: rank != null ? Math.round(rank) : null, priority: cellStr(g(r, C.pri)), name, website: cellStr(g(r, C.web)), ownership: cellStr(g(r, C.own)),
          industry: cellStr(g(r, C.ind)) || cellStr(g(r, C.type)), location: cellStr(g(r, C.loc)), project: cellStr(g(r, C.proj)), project_cr: cellNum(g(r, C.pcr)) || null, project_stage: cellStr(g(r, C.stage)),
          rating: rating.length === 2 ? `${rating[0]} (${rating[1]})` : (rating[0] || null), bank_limits_cr: cellNum(g(r, C.lim)) || null, untied_cr: cellNum(g(r, C.untied)) || null, turnover_cr: cellNum(g(r, C.turn)) || null,
          md: cellStr(g(r, C.md)), cfo: cellStr(g(r, C.cfo)), contacts: [], _notes: [], _type: cellStr(g(r, C.type)),
          trigger_note: cellStr(g(r, C.trig)), aas_solution: cellStr(g(r, C.sol)),
          phone_gap: gapMap.get(keyOf(rank, name)) || gapMap.get(key) || null, facilities: facMap.get(keyOf(rank, name)) || facMap.get(key) || [] };
        groups.set(key, L);
      }
      [[C.c1, C.d1, C.p1, C.e1], [C.c2, C.d2, C.p2, C.e2]].forEach(([a, d, p, e]) => {
        const nm = cellStr(g(r, a)); addContact(L, { name: nm ? titleName(nm) : '', designation: cellStr(g(r, d)) || '', phone: fmtPhone(g(r, p)), email: (cellStr(g(r, e)) || '').replace(/^[-\s]+/, '') });
      });
      const who = cellStr(g(r, C.c1));
      const adr = cellTxt(g(r, C.addr)); if (adr && !L._notes.includes('Address: ' + adr)) L._notes.push('Address: ' + adr);
      const upd = cellTxt(g(r, C.upd)); if (upd && !L._notes.includes('Site update: ' + upd)) L._notes.push('Site update: ' + upd);
      remCols.forEach(i => { const t = cellTxt(g(r, i)); if (!t) return; const line = who ? `${titleName(who)}: ${t}` : t; if (!L._notes.includes(line)) L._notes.push(line); });
    });
  });
  const leads = [...groups.values()].map(L => {
    [[L.md, 'MD / head'], [L.cfo, 'CFO']].forEach(([n, d]) => { if (n && !L.contacts.some(p => norm(p.name) === norm(n))) L.contacts.push({ name: n, designation: d, phone: '', email: '' }); });
    L.contacts.sort((a, b) => (b.phone ? 1 : 0) - (a.phone ? 1 : 0));
    const { _notes, ...rest } = L; return { ...rest, notes: _notes.length ? _notes.join('\n') : null };
  });
  return { leads, rowCount, sheets: { main: mains[0].name, extra: mains.slice(1).map(m => m.name), facilities: facs?.name, gaps: gaps?.name } };
}

/* Merge leads in a batch that are the same company (fixes older uploads). */
function batchDupes(bid) {
  const m = new Map();
  for (const l of S.leads.values()) if (l.batch_id === bid) { const k = norm(l.name); if (!m.has(k)) m.set(k, []); m.get(k).push(l); }
  return [...m.values()].filter(g => g.length > 1);
}
async function mergeBatchDupes(bid) {
  const groups = batchDupes(bid); let removed = 0;
  for (const grp of groups) {
    grp.sort((a, b) => (b.company_id ? 1 : 0) - (a.company_id ? 1 : 0) || (a.rank ?? 9999) - (b.rank ?? 9999) || String(a.created_at).localeCompare(String(b.created_at)));
    const keep = grp[0]; const contacts = JSON.parse(JSON.stringify(keep.contacts || []));
    const notes = (keep.notes ? keep.notes.split('\n') : []);
    for (const o of grp.slice(1)) {
      for (const p of (o.contacts || [])) {
        const ex = contacts.find(x => (p.name && norm(x.name) === norm(p.name)) || (!p.name && p.phone && x.phone === p.phone));
        if (!ex) contacts.push(p);
        else if (p.phone && !String(ex.phone).includes(p.phone)) ex.phone = ex.phone ? `${ex.phone} / ${p.phone}` : p.phone;
      }
      (o.notes ? o.notes.split('\n') : []).forEach(n => { if (!notes.includes(n)) notes.push(n); });
    }
    contacts.forEach(p => { if (p.phone) p.phone = fmtPhone(p.phone); if (p.name) p.name = titleName(p.name); });
    const patch = { contacts, notes: notes.join('\n') || null };
    for (const f of ['company_id', 'website', 'industry', 'location', 'rating', 'bank_limits_cr', 'trigger_note', 'aas_solution', 'phone_gap']) if (!keep[f]) { const v = grp.find(x => x[f]); if (v) patch[f] = v[f]; }
    if (grp.some(x => !x.dropped)) patch.dropped = false;
    await patchLead(keep.id, patch);
    for (const o of grp.slice(1)) { await delRow('leads', o.id); S.leads.delete(o.id); removed++; }
  }
  return { companies: groups.length, removed };
}

function openLeadUpload() {
  let parsed = null, fileName = '';
  // where each row goes: the dropdown, or the row's Type column
  const catFor = (l, kind) => kind === 'auto' ? (typeCat(l._type) || 'client') : kind;
  const split = kind => { const out = { client: [], net: [] }; (parsed?.leads || []).forEach(l => (catFor(l, kind) === 'client' ? out.client : out.net).push(l)); return out; };
  let showSplit = () => {};
  openModal(`<div class="mh"><h2>Upload leads Excel</h2><button class="iconbtn" data-act="closemodal">${ICON.close}</button></div>
    <form class="mb" id="up-form" autocomplete="off">
      <label class="f">Excel file<input type="file" id="up-file" accept=".xlsx,.xls,.csv"></label>
      <div class="grid2"><label class="f">Batch name<input type="text" id="up-name" placeholder="e.g. Maharashtra project leads"></label>
        <label class="f">Given to Shweta on<input type="date" id="up-date" value="${today()}"></label></div>
      <label class="f"><span>Note <span class="hint">(optional)</span></span><input type="text" id="up-notes" placeholder="e.g. Start with priority A"></label>
      ${sharable().length ? `<div class="f" style="display:grid;gap:6px"><span>Who can see this list <span class="hint">Tick one or more. Tick nobody to keep it hidden for now.</span></span><div class="row" id="up-vis" style="gap:14px">${visBoxes('upvis', [])}</div></div>` : ''}
      <label class="f"><span>What is in this list?</span><select id="up-kind">
        <option value="auto">Read the Type column (clients to Leads, others to Banks &amp; network)</option>
        <option value="client">All clients / prospects (Leads)</option>
        ${CATS.filter(x => x.k !== 'client').map(x => `<option value="${x.k}">All ${x.label} (Banks &amp; network)</option>`).join('')}</select></label>
      <div id="up-out" class="small muted">Pick the file. BD Desk reads the main sheet, plus a Facilities sheet and a Mobile needed sheet if the file has them.</div>
      <div class="err" id="up-err"></div>
    </form>
    <div class="mf"><button class="btn" data-act="closemodal">Cancel</button><button class="btn primary" id="up-go" disabled>Upload leads</button></div>`, m => {
    showSplit = () => {
      const box = $('#up-split', m); if (!box || !parsed) return; const kind = $('#up-kind', m).value; const sp = split(kind);
      const by = {}; sp.net.forEach(l => { const k = catFor(l, kind); by[k] = (by[k] || 0) + 1; });
      box.innerHTML = `<div class="note" style="margin-top:8px"><strong>Where they will go</strong><br>
        Leads section: <strong>${plural(sp.client.length, 'client company', 'client companies')}</strong>${sp.client.length ? ' (to be called, tracked under this batch)' : ''}<br>
        Banks &amp; network: <strong>${sp.net.length}</strong>${sp.net.length ? ` (${Object.entries(by).map(([k, n]) => `${n} ${esc(CAT[k].label)}`).join(', ')}). They show there straight away as Not called, with their persons, numbers and old remarks.` : ''}</div>`;
    };
    $('#up-kind', m).addEventListener('change', showSplit);
    try { const w0 = JSON.parse(localStorage.getItem('aas.upVis') || 'null'); const boxes = $$('#up-vis input:not(:disabled)', m);
      if (Array.isArray(w0)) boxes.forEach(x => { x.checked = w0.includes(x.value); }); else if (boxes[0]) boxes[0].checked = true; } catch (e) { const b0 = $('#up-vis input:not(:disabled)', m); if (b0) b0.checked = true; }
    $('#up-file', m).addEventListener('change', async e => {
      const f = e.target.files[0]; if (!f) return; fileName = f.name;
      $('#up-err', m).textContent = ''; $('#up-out', m).textContent = 'Reading the file…'; $('#up-go', m).disabled = true;
      try {
        await loadXLSX();
        const wb = XLSX.read(await f.arrayBuffer(), { type: 'array' });
        parsed = parseLeadsWorkbook(wb);
        if (!$('#up-name', m).value) $('#up-name', m).value = f.name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ');
        const L = parsed.leads; const idx = coByNorm();
        const pc = k => L.filter(l => String(l.priority || '').toUpperCase() === k).length;
        const inCrm = L.filter(l => idx.has(norm(l.name)));
        if (!L.some(l => l._type)) $('#up-kind', m).value = $('#up-kind', m).value === 'auto' ? 'client' : $('#up-kind', m).value;
        showSplit();
        $('#up-out', m).innerHTML = `<div class="note"><strong>${plural(L.length, 'company', 'companies')}</strong> found in “${esc(parsed.sheets.main)}”${parsed.rowCount > L.length ? ` (${parsed.rowCount} rows, grouped so each company comes once with all its persons and numbers)` : ''}.
          ${parsed.sheets.extra.length ? ` Remarks also read from “${parsed.sheets.extra.map(esc).join('”, “')}”.` : ''}
          ${pc('A') + pc('B') + pc('C') ? ` Priority A ${pc('A')}, B ${pc('B')}, C ${pc('C')}.` : ''}
          ${L.filter(l => l.contacts.some(p => p.phone)).length} have a phone number.
          ${parsed.sheets.facilities ? ` Bank facilities read from “${esc(parsed.sheets.facilities)}”.` : ''}
          ${parsed.sheets.gaps ? ` Number gaps read from “${esc(parsed.sheets.gaps)}”.` : ''}
          ${inCrm.length ? `<br>${plural(inCrm.length, 'company is', 'companies are')} already in BD Desk and will be linked: ${inCrm.slice(0, 5).map(l => esc(l.name)).join(', ')}${inCrm.length > 5 ? '…' : ''}` : ''}</div><div id="up-split"></div>`;
        showSplit();
        $('#up-go', m).disabled = !L.length;
      } catch (err) { parsed = null; $('#up-out', m).textContent = ''; $('#up-err', m).textContent = friendlyErr(err); }
    });
    $('#up-go', m).addEventListener('click', async () => {
      const name = $('#up-name', m).value.trim(), date = $('#up-date', m).value;
      if (!parsed) return; if (!name) { $('#up-err', m).textContent = 'Give this batch a name.'; return; }
      if (!date) { $('#up-err', m).textContent = 'Pick the date it was given.'; return; }
      const btn = $('#up-go', m); btn.disabled = true; btn.textContent = 'Uploading…';
      try {
        const idx = coByNorm(); const bid = uuid();
        // banks, CAs, consultants: straight into Banks & network as companies (the lead row still keeps the record)
        const kind = $('#up-kind', m).value; const made = new Map();
        const net = parsed.leads.filter(l => catFor(l, kind) !== 'client' && !idx.has(norm(l.name)));
        const coRows = net.map(l => ({ id: uuid(), name: l.name, category: catFor(l, kind), stage: 'new', source: 'List: ' + name, sector: l._type || l.industry || null,
          city: l.location || null, notes: l.notes ? 'From the list “' + name + '”:\n' + l.notes : null, contacts: (l.contacts || []).filter(p => p.name || p.phone) }));
        for (let i = 0; i < coRows.length; i += 100) {
          const { data, error: e1 } = await sb.from('companies').insert(coRows.slice(i, i + 100)).select();
          if (e1) { if (/category/.test(e1.message || '')) throw new Error('The database is missing one update, so banks and consultants cannot be saved in their section yet. Run supabase/05_banks_network.sql in Supabase, then upload again.'); throw e1; }
          data.forEach(c => { S.companies.set(c.id, c); made.set(norm(c.name), c); });
        }
        const vis = $$('#up-vis input:checked:not(:disabled)', m).map(x => x.value); try { localStorage.setItem('aas.upVis', JSON.stringify(vis)); } catch (e) {}
        const bRow = { id: bid, name, provided_on: date, source_file: fileName, notes: $('#up-notes', m).value.trim() || null, visible_to: vis, assigned_to: vis[0] || meId() };
        let { data: batch, error } = await sb.from('lead_batches').insert(bRow).select().single();
        if (error && /visible_to/.test(error.message || '')) { delete bRow.visible_to; ({ data: batch, error } = await sb.from('lead_batches').insert(bRow).select().single()); if (!error && vis.length > 1) toast('Saved for ' + personName(vis[0]) + ' only. Run 08_list_sharing.sql to share a list with more people.'); }
        if (error && /assigned_to/.test(error.message || '')) { delete bRow.assigned_to; ({ data: batch, error } = await sb.from('lead_batches').insert(bRow).select().single()); }
        if (error) throw error;
        if (UI.leads.who && !vis.includes(UI.leads.who)) UI.leads.who = '';
        S.batches.set(batch.id, batch);
        const rows = parsed.leads.map(({ _type, ...l }) => ({ ...l, id: uuid(), batch_id: bid, company_id: (made.get(norm(l.name)) || idx.get(norm(l.name)))?.id || null }));
        for (let i = 0; i < rows.length; i += 100) {
          const { data, error: e2 } = await sb.from('leads').insert(rows.slice(i, i + 100)).select();
          if (e2) throw e2; data.forEach(r => S.leads.set(r.id, r));
        }
        UI.leads.batch = bid; closeModal();
        const nClient = rows.length - net.length;
        toast(net.length ? `${plural(nClient, 'lead')} added to Leads, ${net.length} added to Banks & network` : `${plural(rows.length, 'lead')} uploaded`);
        const go = nClient ? 'leads' : 'network';
        if (S.route !== go) location.hash = go; else scheduleRender();
      } catch (err) { $('#up-err', m).textContent = friendlyErr(err); btn.disabled = false; btn.textContent = 'Upload leads'; }
    });
  });
}

/* ================= Drawer (company detail) ================= */
function openDrawer(id) { S.leadId = null; S.drawerId = id; renderDrawer(); }
function closeDrawer() { S.drawerId = null; S.leadId = null; $('#drawer')?.remove(); $('#drawer-scrim')?.remove(); }
function renderDrawer() {
  const c = S.companies.get(S.drawerId);
  if (!c) { closeDrawer(); return; }
  const layer = $('#layer');
  let dr = $('#drawer');
  const scroll = dr ? $('.db', dr).scrollTop : 0;
  const confirmDel = dr?.dataset.confirm === '1';
  if (!dr) {
    layer.insertAdjacentHTML('beforeend', '<div class="scrim" id="drawer-scrim" data-act="closedrawer"></div><aside class="drawer" id="drawer" role="dialog" aria-modal="true"></aside>');
    dr = $('#drawer');
  }
  const acts = actsFor(c.id); const t = today();
  const fu = c.next_follow_up;
  dr.innerHTML = `<div class="dh">
      <div class="row" style="justify-content:space-between;align-items:flex-start;flex-wrap:nowrap"><div style="min-width:0"><div class="eyebrow">${esc(c.source || 'Company')}${c.city ? ' · ' + esc(c.city) : ''}</div><h2 style="font-size:20px;margin-top:2px">${esc(c.name)}</h2></div>
        <button class="iconbtn" data-act="closedrawer" title="Close">${ICON.close}</button></div>
      <div class="row">
        ${isNet(c) ? '' : `<select id="dr-stage" aria-label="Stage" style="width:auto">${STAGES.map(s => `<option value="${s.k}" ${c.stage === s.k ? 'selected' : ''}>${s.label}</option>`).join('')}</select>`}
        <select id="dr-cat" aria-label="Type" style="width:auto">${CATS.map(x => `<option value="${x.k}" ${catOf(c) === x.k ? 'selected' : ''}>${x.label}</option>`).join('')}</select>
        <button class="btn primary sm" data-act="log" data-co="${c.id}">${ICON.plus}Log call</button>
        <button class="btn sm" data-act="editco" data-id="${c.id}">${ICON.edit}Edit details</button>
        ${isAdmin() ? `<button class="btn sm ghost danger" data-act="delco-ask">Delete</button>` : ''}
      </div>
      ${confirmDel ? `<div class="note warn row" style="justify-content:space-between">Remove ${esc(c.name)} and its ${plural(acts.length, 'call')} from BD Desk?<span class="row"><button class="btn sm danger solid" data-act="delco" data-id="${c.id}">Delete</button><button class="btn sm" data-act="delco-cancel">Cancel</button></span></div>` : ''}
    </div>
    <div class="db">
      <div class="followbox">
        <div><div class="eyebrow">Next follow-up</div><div style="margin-top:2px">${fu ? dueHTML(fu, c.next_follow_up_time) + (c.follow_up_note ? ` <span class="small muted">· ${esc(c.follow_up_note)}</span>` : '') : '<span class="muted">None set</span>'}</div></div>
        <div class="row">${fu ? `<button class="btn sm ghost" data-act="snooze" data-id="${c.id}">+1 day</button><button class="btn sm ghost" data-act="fudone" data-id="${c.id}">Clear</button>` : ''}
          <input type="date" id="dr-fu" value="${fu || ''}" aria-label="Set follow-up date" style="width:auto"></div>
      </div>
      ${c.meeting_date ? `<div class="followbox"><div><div class="eyebrow">Meeting</div><div style="margin-top:2px">${c.meeting_date < t ? `<span class="due over">${esc(fMed(c.meeting_date))}, past. Log how it went.</span>` : dueHTML(c.meeting_date, c.meeting_time)}</div></div><button class="btn sm ghost" data-act="mtgclear" data-id="${c.id}">Remove</button></div>` : ''}
      <section><h3 style="margin-bottom:8px">Details</h3><dl class="kv">
        <dt>Requirement</dt><dd>${esc(c.requirement || '—')}${c.amount_cr ? ` · ₹${esc(c.amount_cr)} Cr` : ''}</dd>
        <dt>Existing bankers</dt><dd>${esc(c.banks || '—')}</dd>
        <dt>Sector</dt><dd>${esc(c.sector || '—')}</dd>
        <dt>Website</dt><dd>${c.website ? `<a href="${esc(/^https?:/.test(c.website) ? c.website : 'https://' + c.website)}" target="_blank" rel="noopener">${esc(c.website)}</a>` : '—'}</dd>
        <dt>Notes</dt><dd style="white-space:pre-wrap">${esc(c.notes || '—')}</dd>
        <dt>Added</dt><dd>${esc(fMed(String(c.created_at).slice(0, 10)))}${c.created_by ? ' by ' + esc(personName(c.created_by)) : ''}</dd>
      </dl></section>
      <section><h3 style="margin-bottom:4px">Contacts</h3>${(c.contacts || []).length ? (c.contacts || []).map(p => `<div class="contact"><div><strong>${esc(p.name || 'Unnamed')}</strong>${p.designation ? ` <span class="muted small">${esc(p.designation)}</span>` : ''}</div><div></div>
        <div class="small">${phoneHTML(p.phone)} ${p.email ? `<span class="phone"><span>${esc(p.email)}</span><button class="iconbtn" data-act="copy" data-text="${esc(p.email)}" title="Copy email">${ICON.copy}</button></span>` : ''}</div></div>`).join('')
        : '<p class="muted small">No contacts yet. Add one with Edit details, or by logging a call.</p>'}</section>
      <section><h3 style="margin-bottom:4px">History <span class="muted small">${plural(acts.length, 'call')}</span></h3><div class="timeline">${acts.length ? acts.map(a => `<div class="tl"><div class="d">${esc(fMed(a.call_date))}</div><div class="b">
        <div class="row" style="gap:6px">${chip(a.outcome)}<span class="small">${esc(a.person || '')}</span><span class="small muted">· ${esc(byName(a))}</span>${canEditAct(a) ? `<button class="iconbtn" data-act="editcall" data-id="${a.id}" title="Edit this call">${ICON.edit}</button>` : ''}</div>
        ${a.remarks ? `<div style="white-space:pre-wrap">${esc(a.remarks)}</div>` : ''}
        <div class="small muted">${[a.profile_shared ? 'Profile shared ' + SHARED[a.profile_shared]?.toLowerCase() : '', a.follow_up ? 'Follow-up ' + fShort(a.follow_up) + (a.follow_up_time ? ' ' + a.follow_up_time : '') : ''].filter(Boolean).map(esc).join(' · ')}</div></div></div>`).join('')
        : '<p class="muted small">No calls logged yet.</p>'}</div></section>
    </div>`;
  dr.dataset.confirm = confirmDel ? '1' : '';
  $('.db', dr).scrollTop = scroll;
  $('#dr-cat').addEventListener('change', async e => { try { await patchCompany(c.id, { category: e.target.value }); toast(e.target.value === 'client' ? 'Moved to Companies' : 'Moved to Banks & network'); } catch (err) { fail(/category/.test(err.message || '') ? 'Run supabase/05_banks_network.sql in Supabase first.' : err); } });
  $('#dr-stage')?.addEventListener('change', async e => { try { await patchCompany(c.id, { stage: e.target.value }); toast('Stage updated'); } catch (err) { fail(err); } });
  $('#dr-fu').addEventListener('change', async e => { try { await patchCompany(c.id, { next_follow_up: e.target.value || null }); toast(e.target.value ? 'Follow-up set' : 'Follow-up cleared'); } catch (err) { fail(err); } });
}

/* ================= Modals ================= */
function openModal(html, onMount) {
  closeModal();
  $('#layer').insertAdjacentHTML('beforeend', `<div class="modal-wrap" id="modal"><div class="scrim" data-act="closemodal"></div><div class="modal" role="dialog" aria-modal="true">${html}</div></div>`);
  onMount?.($('#modal .modal'));
}
function closeModal() { $('#modal')?.remove(); }
const quickDates = target => {
  const t = today(); const nextMon = addDays(weekStart(t), 7);
  return `<div class="quick">${[['Tomorrow', addDays(t, 1)], ['In 2 days', addDays(t, 2)], ['Next Mon', nextMon], ['1 week', addDays(t, 7)], ['1 month', addMonths(t, 1)], ['3 months', addMonths(t, 3)]]
    .map(([l, d]) => `<button type="button" data-qd="${target}" data-d="${d}">${l}</button>`).join('')}</div>`;
};

/* ---------- Log / edit call ---------- */
let curActId = null;
function currentActId() { return curActId; }
function openLog({ companyId = null, actId = null, category = 'client' } = {}) {
  curActId = actId;
  const a = actId ? S.acts.get(actId) : null;
  const cid = a ? a.company_id : companyId;
  const c = cid ? S.companies.get(cid) : null;
  const M = { companyId: cid, outcome: a?.outcome || '', actId };
  const last = c ? lastAct(c.id) : null;
  let lastBy = ''; try { lastBy = localStorage.getItem('aas.by') || ''; } catch (e) { /* ignore */ }
  openModal(`<div class="mh"><h2>${a ? 'Edit call' : 'Log a call'}</h2><button class="iconbtn" data-act="closemodal">${ICON.close}</button></div>
    <form class="mb" id="lc-form" autocomplete="off">
      <div class="grid3" style="align-items:start">
        <label class="f" style="grid-column:span 2">Company
          <div class="ac"><input type="text" id="lc-co" value="${esc(c?.name || '')}" ${a ? 'disabled' : ''} placeholder="Start typing a company name" required><div class="ac-list" id="lc-co-list" hidden></div></div>
          <span id="lc-co-note" class="small muted"></span>
          <span id="lc-cat-wrap" class="row small" hidden style="gap:6px">Type of contact <select id="lc-cat" style="width:auto;padding:3px 8px">${CATS.map(x => `<option value="${x.k}">${x.label}</option>`).join('')}</select></span></label>
        <label class="f">Date<input type="date" id="lc-date" value="${a?.call_date || today()}" required></label>
      </div>
      <div class="grid3">
        <label class="f">Person spoken to<input type="text" id="lc-person" value="${esc(a?.person || '')}"></label>
        <label class="f">Designation<input type="text" id="lc-desig" value="${esc(a?.designation || '')}"></label>
        <label class="f">Contact number<input type="text" id="lc-phone" value="${esc(a?.phone || '')}" placeholder="98xxxxxxxx / 022-xxxxxxxx"></label>
      </div>
      <div id="lc-pick-wrap" class="f" style="display:grid;gap:6px" hidden><span class="small" style="font-weight:500">Saved persons at this company <span class="hint">(click to fill)</span></span><div class="pickers" id="lc-pick"></div>
        <div id="lc-newp" class="newperson" hidden>
          <div class="grid2" style="grid-template-columns:repeat(4,minmax(0,1fr))">
            <label class="f">Name<input type="text" id="np-name"></label><label class="f">Designation<input type="text" id="np-desig"></label>
            <label class="f">Phone<input type="text" id="np-phone"></label><label class="f">Email<input type="email" id="np-email"></label></div>
          <div class="row"><button type="button" class="btn sm primary" id="np-save">Save person</button><button type="button" class="btn sm" id="np-cancel">Cancel</button><span class="err" id="np-err"></span></div>
        </div></div>
      <div class="f" style="display:grid;gap:6px"><span class="small" style="font-weight:500">Status</span>
        <div class="outcomes" id="lc-outs">${OUTCOMES.map(o => `<button type="button" data-o="${o.k}" class="tone-${o.tone} ${M.outcome === o.k ? 'on' : ''}" title="${esc(GUIDE[o.k])}">${o.label}</button>`).join('')}</div></div>
      <label class="f">Remarks / next step<textarea id="lc-rem" rows="3" placeholder="What was said, what happens next">${esc(a?.remarks || '')}</textarea></label>
      <div id="lc-mtg" class="grid3" hidden>
        <label class="f">Meeting date<input type="date" id="lc-mdate" value="${c?.meeting_date || ''}"></label>
        <label class="f">Meeting time<input type="time" id="lc-mtime" value="${esc(c?.meeting_time || '')}"></label>
      </div>
      <div class="grid3">
        <label class="f"><span id="lc-fu-label">Follow-up date</span><input type="date" id="lc-fu" value="${a?.follow_up || ''}"></label>
        <label class="f"><span>Time <span class="hint">(optional)</span></span><input type="time" id="lc-fut" value="${esc(/^\d\d:\d\d$/.test(a?.follow_up_time || '') ? a.follow_up_time : '')}"></label>
        <label class="f">Company profile shared<select id="lc-shared">${Object.entries(SHARED).map(([k, l]) => `<option value="${k}" ${(a?.profile_shared || '') === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      </div>
      ${quickDates('lc-fu')}
      <details class="more"><summary>Requirement${isAdmin() ? ' and logged by' : ''}</summary>
        <div class="grid3">
          <label class="f">Requirement<select id="lc-req"><option value="">—</option>${REQS.map(r => `<option ${c?.requirement === r ? 'selected' : ''}>${r}</option>`).join('')}</select></label>
          <label class="f">Amount (₹ Cr)<input type="number" step="0.01" min="0" id="lc-amt" value="${c?.amount_cr ?? ''}"></label>
          <label class="f" ${isAdmin() ? '' : 'hidden'}>Logged by<select id="lc-by">${peopleNames().map(n => `<option ${(a ? byName(a) : (lastBy || S.me.full_name)) === n ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
        </div></details>
      ${last && !a ? `<div class="note"><strong>Last call ${esc(fShort(last.call_date))}:</strong> ${chip(last.outcome)} ${esc(last.remarks || '')}</div>` : ''}
      <div class="err" id="lc-err"></div>
    </form>
    <div class="mf">${a && isAdmin() ? '<span class="left" id="lc-delwrap"><button class="btn ghost danger" data-act="delcall-ask">Delete call</button></span>' : ''}
      <button class="btn" data-act="closemodal">Cancel</button>${a ? '' : '<button class="btn" id="lc-next">Save and log next</button>'}<button class="btn primary" id="lc-save">Save</button></div>`, m => {
    const coIn = $('#lc-co', m), list = $('#lc-co-list', m), note = $('#lc-co-note', m);
    const drawPick = () => {
      const co = M.companyId && S.companies.get(M.companyId);
      const list = (co?.contacts || []).filter(p => p.name || p.phone);
      $('#lc-pick-wrap', m).hidden = !co;
      const cur = norm($('#lc-person', m).value);
      $('#lc-pick', m).innerHTML = list.map((p, i) => `<button type="button" data-pc="${i}" class="${cur && norm(p.name) === cur ? 'on' : ''}"><strong>${esc(p.name || 'No name')}</strong>${p.designation ? ` <span class="muted">${esc(p.designation)}</span>` : ''}${p.phone ? ` <span class="muted">· ${esc(p.phone)}</span>` : ''}</button>`).join('')
        + `<button type="button" data-pc="new" class="newp">+ Add new person</button>`;
    };
    $('#lc-pick', m).addEventListener('click', e => {
      const bt = e.target.closest('[data-pc]'); if (!bt) return;
      const co = M.companyId && S.companies.get(M.companyId);
      const list = (co?.contacts || []).filter(p => p.name || p.phone);
      if (bt.dataset.pc === 'new') { ['name', 'desig', 'phone', 'email'].forEach(k => { $('#np-' + k, m).value = ''; }); $('#np-err', m).textContent = ''; $('#lc-newp', m).hidden = false; $('#np-name', m).focus(); return; }
      const p = list[+bt.dataset.pc];
      $('#lc-person', m).value = p.name || ''; $('#lc-desig', m).value = p.designation || ''; $('#lc-phone', m).value = p.phone || '';
      drawPick(); $('#lc-outs button', m).focus();
    });
    $('#np-cancel', m).addEventListener('click', () => { $('#lc-newp', m).hidden = true; });
    $('#np-save', m).addEventListener('click', async () => {
      const co = M.companyId && S.companies.get(M.companyId); if (!co) return;
      const p = { name: $('#np-name', m).value.trim(), designation: $('#np-desig', m).value.trim(), phone: $('#np-phone', m).value.trim(), email: $('#np-email', m).value.trim() };
      if (!p.name && !p.phone) { $('#np-err', m).textContent = 'Enter at least a name or a phone number.'; return; }
      if (p.name && (co.contacts || []).some(x => norm(x.name) === norm(p.name))) { $('#np-err', m).textContent = 'This person is already saved. Click their name above.'; return; }
      const btn = $('#np-save', m); btn.disabled = true;
      try {
        await patchCompany(co.id, { contacts: [...(co.contacts || []), p] });
        $('#lc-person', m).value = p.name; $('#lc-desig', m).value = p.designation; $('#lc-phone', m).value = p.phone;
        $('#lc-newp', m).hidden = true; drawPick(); toast(`${p.name || 'Person'} saved to ${co.name}`);
      } catch (err) { $('#np-err', m).textContent = friendlyErr(err); }
      btn.disabled = false;
    });
    $('#lc-person', m).addEventListener('input', () => drawPick());
    const fillPeople = () => {
      const co = M.companyId && S.companies.get(M.companyId);
      setTimeout(drawPick, 0);
      if (co && !a) {
        $('#lc-req', m).value = co.requirement || ''; $('#lc-amt', m).value = co.amount_cr ?? '';
        const p = primaryContact(co);
        if (p && !$('#lc-person', m).value) { $('#lc-person', m).value = p.name || ''; $('#lc-desig', m).value = p.designation || ''; $('#lc-phone', m).value = p.phone || ''; }
      }
    };
    const setNote = () => {
      const v = coIn.value.trim();
      if (M.companyId) { const co = S.companies.get(M.companyId); note.innerHTML = co ? `${isNet(co) ? catChip(catOf(co)) : stageChip(co.stage)} ${plural(actsFor(co.id).length, 'earlier call')}` : ''; }
      else note.innerHTML = v ? '<span>New name. It will be added to BD Desk.</span>' : '';
      $('#lc-cat-wrap', m).hidden = !!M.companyId || !v;
      if (!M.companyId && v && !catTouched) $('#lc-cat', m).value = guessCat(v) || category;
    };
    let catTouched = category !== 'client';
    $('#lc-cat', m).value = category;
    $('#lc-cat', m).addEventListener('change', () => { catTouched = true; });
    let hl = 0, hits = [];
    const showList = () => {
      const v = coIn.value.trim(); const nv = norm(v);
      M.companyId = null;
      const exact = [...S.companies.values()].find(x => norm(x.name) === nv && nv);
      if (exact) M.companyId = exact.id;
      hits = v ? [...S.companies.values()].filter(x => x.name.toLowerCase().includes(v.toLowerCase()) || (nv.length > 2 && (norm(x.name).includes(nv) || nv.includes(norm(x.name))))).slice(0, 8) : [];
      hl = 0;
      list.innerHTML = hits.map((x, i) => `<button type="button" data-pick="${x.id}" class="${i === hl ? 'hl' : ''}">${esc(x.name)} <span class="small muted">${esc(isNet(x) ? CAT[catOf(x)].label : (STG[x.stage]?.label || ''))}</span></button>`).join('');
      list.hidden = !hits.length || (hits.length === 1 && hits[0].id === M.companyId);
      setNote(); fillPeople();
    };
    const pick = id => { M.companyId = id; coIn.value = S.companies.get(id).name; list.hidden = true; setNote(); fillPeople(); $('#lc-person', m).focus(); };
    coIn.addEventListener('input', showList);
    coIn.addEventListener('keydown', e => {
      if (list.hidden) return;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); hl = Math.max(0, Math.min(hits.length - 1, hl + (e.key === 'ArrowDown' ? 1 : -1))); $$('button', list).forEach((b, i) => b.classList.toggle('hl', i === hl)); }
      if (e.key === 'Enter') { e.preventDefault(); if (hits[hl]) pick(hits[hl].id); }
      if (e.key === 'Escape') list.hidden = true;
    });
    list.addEventListener('mousedown', e => { const b = e.target.closest('[data-pick]'); if (b) { e.preventDefault(); pick(b.dataset.pick); } });
    coIn.addEventListener('blur', () => setTimeout(() => { list.hidden = true; }, 120));
    $('#lc-person', m).addEventListener('change', e => {
      const co = M.companyId && S.companies.get(M.companyId);
      const p = (co?.contacts || []).find(x => norm(x.name) === norm(e.target.value) && x.name);
      if (p) { $('#lc-desig', m).value = p.designation || ''; $('#lc-phone', m).value = p.phone || ''; }
    });
    const syncOutcome = () => {
      $$('#lc-outs button', m).forEach(b => b.classList.toggle('on', b.dataset.o === M.outcome));
      $('#lc-mtg', m).hidden = M.outcome !== 'mtg_sched';
      $('#lc-fu-label', m).textContent = M.outcome === 'mtg_sched' ? 'Call before meeting (optional)' : (M.outcome === 'no_req' ? 'Revisit on (optional)' : 'Follow-up date');
    };
    $('#lc-outs', m).addEventListener('click', e => { const b = e.target.closest('[data-o]'); if (!b) return; M.outcome = b.dataset.o; syncOutcome(); });
    syncOutcome(); setNote(); if (M.companyId) { const keep = $('#lc-person', m).value; fillPeople(); if (a) $('#lc-person', m).value = keep; }
    $('#lc-save', m).addEventListener('click', () => saveCall(M, m, false));
    $('#lc-next', m)?.addEventListener('click', () => saveCall(M, m, true));
    $('#lc-form', m).addEventListener('submit', e => { e.preventDefault(); saveCall(M, m, false); });
    (c ? $('#lc-person', m) : coIn).focus();
  });
}

async function saveCall(M, m, another) {
  const err = $('#lc-err', m); err.textContent = '';
  const v = id => $(id, m).value.trim();
  const name = v('#lc-co'), date = v('#lc-date');
  if (!name) { err.textContent = 'Enter the company name.'; return; }
  if (!date) { err.textContent = 'Pick the call date.'; return; }
  if (!M.outcome) { err.textContent = 'Pick a status for this call.'; return; }
  const btns = $$('.mf .btn', m.parentElement); btns.forEach(b => b.disabled = true);
  try {
    const editing = M.actId ? S.acts.get(M.actId) : null;
    let co = M.companyId ? S.companies.get(M.companyId) : [...S.companies.values()].find(x => norm(x.name) === norm(name));
    const isNew = !co;
    co = co ? JSON.parse(JSON.stringify(co)) : { id: uuid(), name, stage: 'new', contacts: [], source: 'Cold call', category: $('#lc-cat', m).value || 'client' };
    const person = v('#lc-person'), desig = v('#lc-desig'), phone = v('#lc-phone');
    if (person || phone) {
      const ex = (co.contacts || []).find(x => person ? norm(x.name) === norm(person) && x.name : (x.phone && x.phone === phone));
      if (ex) { if (desig) ex.designation = desig; if (phone) ex.phone = phone; }
      else co.contacts = [...(co.contacts || []), { name: person, designation: desig, phone, email: '' }];
    }
    const req = v('#lc-req'), amt = v('#lc-amt');
    if (req) co.requirement = req;
    else if (M.outcome === 'opp_rating' && !co.requirement) co.requirement = 'Credit rating';
    if (amt) co.amount_cr = Number(amt);
    const fu = v('#lc-fu') || null, fut = v('#lc-fut') || null;
    const latest = lastAct(co.id);
    const isLatest = !editing || !latest || latest.id === editing.id || date >= latest.call_date;
    if (isLatest) {
      co.stage = nextStage(co.stage, M.outcome);
      co.next_follow_up = fu; co.next_follow_up_time = fut; co.follow_up_note = null;
      if (M.outcome === 'mtg_sched' && v('#lc-mdate')) { co.meeting_date = v('#lc-mdate'); co.meeting_time = v('#lc-mtime') || null; if (fu) co.follow_up_note = 'Confirm meeting on ' + fShort(co.meeting_date); }
      if (M.outcome === 'mtg_done') { co.meeting_date = null; co.meeting_time = null; }
    }
    const { created_at, updated_at, ...coRow } = co;
    await saveCompany(coRow);
    const by = (isAdmin() && v('#lc-by')) || (editing ? byName(editing) : S.me.full_name);
    try { localStorage.setItem('aas.by', by); } catch (e) { /* ignore */ }
    const byProfile = [...S.profiles.values()].find(p => p.full_name === by);
    const row = {
      id: editing?.id || uuid(), company_id: co.id, call_date: date, person, designation: desig, phone,
      outcome: M.outcome, remarks: v('#lc-rem'), profile_shared: v('#lc-shared') || null, follow_up: fu, follow_up_time: fut,
      by_id: editing ? editing.by_id : (isAdmin() ? (byProfile?.id || meId()) : meId()), by_name: by,
    };
    if (editing && isAdmin() && byProfile) row.by_id = byProfile.id;
    await saveAct(row);
    scheduleRender();
    const fromLead = !editing && [...S.leads.values()].some(l => (l.company_id === co.id || norm(l.name) === norm(co.name)) && !l.dropped);
    toast(editing ? 'Call updated' : fromLead ? `Call logged. ${co.name} moved from Leads to Companies.` : `Call logged for ${co.name}`);
    if (another) openLog(); else closeModal();
  } catch (e) { err.textContent = friendlyErr(e); btns.forEach(b => b.disabled = false); }
}

/* ---------- Company form ---------- */
function openCompanyForm(id = null, presetName = '', presetCat = 'client') {
  const c = id ? S.companies.get(id) : null;
  const blank = () => ({ name: '', designation: '', phone: '', email: '' });
  const contacts = JSON.parse(JSON.stringify(c?.contacts || []));
  while (contacts.length < 3) contacts.push(blank());
  const contactRows = () => contacts.map((p, i) => `<div class="grid2" style="grid-template-columns:repeat(4,minmax(0,1fr)) auto;align-items:end" data-ci="${i}">
      <label class="f">Name<input type="text" data-cf="name" value="${esc(p.name)}"></label><label class="f">Designation<input type="text" data-cf="designation" value="${esc(p.designation)}"></label>
      <label class="f">Phone<input type="text" data-cf="phone" value="${esc(p.phone)}"></label><label class="f">Email<input type="email" data-cf="email" value="${esc(p.email || '')}"></label>
      <button type="button" class="iconbtn" data-rmc="${i}" title="Remove contact">${ICON.close}</button></div>`).join('');
  openModal(`<div class="mh"><h2>${c ? 'Edit company' : 'Add company'}</h2><button class="iconbtn" data-act="closemodal">${ICON.close}</button></div>
    <form class="mb" id="cf-form" autocomplete="off">
      <div class="grid2" style="grid-template-columns:minmax(0,2fr) minmax(0,1fr)">
        <label class="f">Company / firm name<input type="text" id="cf-name" value="${esc(c?.name || presetName)}" required><span class="small" id="cf-dupe"></span></label>
        <label class="f">Type<select id="cf-cat">${CATS.map(x => `<option value="${x.k}" ${(c ? catOf(c) : presetCat) === x.k ? 'selected' : ''}>${x.label}</option>`).join('')}</select></label>
      </div>
      <div class="grid3">
        <label class="f">Stage<select id="cf-stage">${STAGES.map(s => `<option value="${s.k}" ${(c?.stage || 'new') === s.k ? 'selected' : ''}>${s.label}</option>`).join('')}</select></label>
        <label class="f">Source<select id="cf-source">${SOURCES.map(s => `<option ${(c?.source || 'Cold call') === s ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
        <label class="f">City<input type="text" id="cf-city" value="${esc(c?.city || '')}"></label>
      </div>
      <div class="grid3">
        <label class="f">Requirement<select id="cf-req"><option value="">—</option>${REQS.map(r => `<option ${c?.requirement === r ? 'selected' : ''}>${r}</option>`).join('')}</select></label>
        <label class="f">Amount (₹ Cr)<input type="number" step="0.01" min="0" id="cf-amt" value="${c?.amount_cr ?? ''}"></label>
        <label class="f">Sector<input type="text" id="cf-sector" value="${esc(c?.sector || '')}"></label>
      </div>
      <div class="grid2">
        <label class="f">Existing bankers<input type="text" id="cf-banks" value="${esc(c?.banks || '')}" placeholder="e.g. SBI, Union Bank"></label>
        <label class="f">Website<input type="text" id="cf-web" value="${esc(c?.website || '')}"></label>
      </div>
      <label class="f">Notes<textarea id="cf-notes" rows="3">${esc(c?.notes || '')}</textarea></label>
      <div class="stack" style="gap:8px"><div class="row" style="justify-content:space-between"><div><h3>Contact persons</h3><div class="small muted">One row per person. For two numbers of the same person, use a slash in Phone.</div></div><button type="button" class="btn sm" id="cf-addc">${ICON.plus}Add contact</button></div><div id="cf-contacts" class="stack" style="gap:10px">${contactRows()}</div></div>
      <div class="err" id="cf-err"></div>
    </form>
    <div class="mf"><button class="btn" data-act="closemodal">Cancel</button><button class="btn primary" id="cf-save">${c ? 'Save changes' : 'Add company'}</button></div>`, m => {
    const readContacts = () => $$('[data-ci]', m).forEach(row => { const p = contacts[+row.dataset.ci]; $$('[data-cf]', row).forEach(i => { p[i.dataset.cf] = i.value.trim(); }); });
    const redraw = () => { $('#cf-contacts', m).innerHTML = contactRows(); };
    $('#cf-addc', m).addEventListener('click', () => { readContacts(); contacts.push({ name: '', designation: '', phone: '', email: '' }); redraw(); });
    $('#cf-contacts', m).addEventListener('click', e => { const b = e.target.closest('[data-rmc]'); if (!b) return; readContacts(); contacts.splice(+b.dataset.rmc, 1); redraw(); });
    const dupe = () => { const nv = norm($('#cf-name', m).value); const d = nv && [...S.companies.values()].find(x => x.id !== c?.id && norm(x.name) === nv);
      $('#cf-dupe', m).innerHTML = d ? `<span class="err">${esc(d.name)} is already in the CRM. <button type="button" class="btn sm" data-act="open" data-id="${d.id}">Open it</button></span>` : ''; return d; };
    $('#cf-name', m).addEventListener('input', dupe); dupe();
    $('#cf-save', m).addEventListener('click', async () => {
      readContacts();
      const name = $('#cf-name', m).value.trim();
      if (!name) { $('#cf-err', m).textContent = 'Enter the company name.'; return; }
      if (dupe()) { $('#cf-err', m).textContent = 'This company already exists. Open the existing one instead.'; return; }
      const row = { id: c?.id || uuid(), name, category: $('#cf-cat', m).value, stage: $('#cf-stage', m).value, source: $('#cf-source', m).value, city: $('#cf-city', m).value.trim() || null,
        requirement: $('#cf-req', m).value || null, amount_cr: $('#cf-amt', m).value ? Number($('#cf-amt', m).value) : null, sector: $('#cf-sector', m).value.trim() || null,
        banks: $('#cf-banks', m).value.trim() || null, website: $('#cf-web', m).value.trim() || null, notes: $('#cf-notes', m).value.trim() || null,
        contacts: contacts.filter(p => p.name || p.phone || p.email) };
      $('#cf-save', m).disabled = true;
      try { const saved = await saveCompany(row); closeModal(); toast(c ? 'Saved' : 'Added'); scheduleRender(); if (!c) openDrawer(saved.id); }
      catch (e) { $('#cf-err', m).textContent = friendlyErr(e); $('#cf-save', m).disabled = false; }
    });
    $('#cf-name', m).focus();
  });
}

/* ---------- Team login forms ---------- */
async function callUsers(body) {
  const { data, error } = await sb.functions.invoke('manage-users', { body });
  if (error) {
    let msg = error.message;
    try { const j = await error.context?.json?.(); if (j?.error) msg = j.error; } catch (e) { /* ignore */ }
    if (/not found|404|Failed to send/i.test(msg)) msg = 'The “manage-users” function is not set up yet. See step 5 of SETUP-GUIDE.md.';
    throw new Error(msg);
  }
  if (data?.error) throw new Error(data.error);
  return data;
}
const genPass = () => { const w = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = ''; const r = crypto.getRandomValues(new Uint32Array(12)); r.forEach(x => { s += w[x % w.length]; }); return s; };
async function reloadProfiles() { const { data } = await sb.from('profiles').select('*'); if (data) S.profiles = new Map(data.map(r => [r.id, r])); scheduleRender(); }
function openUserForm(id = null) {
  const p = id ? S.profiles.get(id) : null; const self = p?.id === meId();
  openModal(`<div class="mh"><h2>${p ? 'Manage login' : 'Add login'}</h2><button class="iconbtn" data-act="closemodal">${ICON.close}</button></div>
    <form class="mb" id="uf" autocomplete="off">
      <label class="f">Full name<input type="text" id="uf-name" value="${esc(p?.full_name || '')}" required></label>
      ${p ? `<div class="f" style="display:grid;gap:4px"><span class="small" style="font-weight:500">Email</span><span>${esc(p.email || '')}</span></div>` : '<label class="f">Email<input type="email" id="uf-email" required></label>'}
      <div class="grid2">
        <label class="f">Role<select id="uf-role" ${self ? 'disabled' : ''}><option value="user" ${p?.role !== 'admin' ? 'selected' : ''}>User (logs calls, works pipeline)</option><option value="admin" ${p?.role === 'admin' ? 'selected' : ''}>Admin (everything)</option></select></label>
        ${p ? `<label class="f">Status<select id="uf-active" ${self ? 'disabled' : ''}><option value="1" ${p.active ? 'selected' : ''}>Active</option><option value="0" ${!p.active ? 'selected' : ''}>Switched off (can't sign in)</option></select></label>` : '<span></span>'}
      </div>
      <label class="f"><span>${p ? 'Set a new password' : 'Password'} <span class="hint">${p ? 'Leave blank to keep the current one. ' : ''}At least 8 characters.</span></span>
        <div class="row" style="flex-wrap:nowrap"><input type="text" id="uf-pass" ${p ? '' : 'required'} minlength="8" autocomplete="new-password"><button type="button" class="btn sm" id="uf-gen">Generate</button></div></label>
      <div class="err" id="uf-err"></div>
      ${p && !self ? `<div class="note warn" id="uf-delbox" style="display:grid;gap:8px"><strong>Delete this login</strong>
        <span class="small">${esc(p.full_name || p.email)} will not be able to sign in again. Their ${plural([...S.acts.values()].filter(a => a.by_id === p.id).length, 'call')} and all history stay in BD Desk with their name. To stop access for a while instead, set Status to Switched off.</span>
        ${[...S.batches.values()].some(b => visTo(b).includes(p.id)) ? `<label class="f"><span>Give their ${plural([...S.batches.values()].filter(b => visTo(b).includes(p.id)).length, 'leads list')} to</span><select id="uf-listsTo">${[...S.profiles.values()].filter(x => x.id !== p.id && x.active).sort((x, y) => (x.role === 'admin') - (y.role === 'admin')).map(x => `<option value="${x.id}">${esc(x.full_name || x.email)}</option>`).join('')}<option value="">Everyone</option></select></label>` : ''}
        <span id="uf-delbtns"><button type="button" class="btn sm danger" id="uf-del">Delete login</button></span></div>` : ''}
    </form>
    <div class="mf"><button class="btn" data-act="closemodal">Cancel</button><button class="btn primary" id="uf-save">${p ? 'Save' : 'Create login'}</button></div>`, m => {
    const del = $('#uf-del', m);
    if (del) del.addEventListener('click', () => {
      $('#uf-delbtns', m).innerHTML = `<span class="small"><strong>Sure? This cannot be undone.</strong></span> <button type="button" class="btn sm danger" id="uf-del2">Yes, delete login</button> <button type="button" class="btn sm ghost" id="uf-del0">No</button>`;
      $('#uf-del0', m).addEventListener('click', () => openUserForm(id));
      $('#uf-del2', m).addEventListener('click', async e => {
        e.target.disabled = true; e.target.textContent = 'Deleting…';
        try {
          await callUsers({ action: 'delete', id: p.id, lists_to: $('#uf-listsTo', m)?.value || null });
          closeModal(); toast('Login deleted. Their calls stay in BD Desk.');
          await reloadProfiles(); await loadAll();
        } catch (err) { $('#uf-err', m).textContent = /Unknown action/i.test(err.message) ? 'The manage-users function on Supabase is the old version. Paste the new index.ts into it and deploy, then try again.' : friendlyErr(err); e.target.disabled = false; e.target.textContent = 'Yes, delete login'; }
      });
    });
    $('#uf-gen', m).addEventListener('click', () => { $('#uf-pass', m).value = genPass(); });
    $('#uf-save', m).addEventListener('click', async () => {
      const err = $('#uf-err', m); err.textContent = '';
      const name = $('#uf-name', m).value.trim(), pass = $('#uf-pass', m).value;
      if (!name) { err.textContent = 'Enter the person’s name.'; return; }
      if ((!p || pass) && pass.length < 8) { err.textContent = 'Password must be at least 8 characters.'; return; }
      const btn = $('#uf-save', m); btn.disabled = true; btn.textContent = 'Saving…';
      try {
        if (p) {
          const body = { action: 'update', id: p.id, full_name: name };
          if (!self) { body.role = $('#uf-role', m).value; body.active = $('#uf-active', m).value === '1'; }
          if (pass) body.password = pass;
          await callUsers(body);
        } else {
          const email = $('#uf-email', m).value.trim();
          if (!email) throw new Error('Enter the email address.');
          await callUsers({ action: 'create', email, password: pass, full_name: name, role: $('#uf-role', m).value });
        }
        await reloadProfiles(); await loadAll();
        const email = p ? p.email : $('#uf-email', m).value.trim();
        if (pass) {
          $('.mb', m).innerHTML = `<p>${p ? 'Password updated' : 'Login created'} for <strong>${esc(name)}</strong>. Share these details with them privately:</p>
            <div class="note" style="font-size:14px">Link: ${esc(location.origin + location.pathname)}<br>Email: ${esc(email)}<br>Password: <strong>${esc(pass)}</strong></div>
            <div><button class="btn" data-act="copy" data-text="${esc(`AAS BD Desk login\nLink: ${location.origin + location.pathname}\nEmail: ${email}\nPassword: ${pass}`)}">${ICON.copy}Copy login details</button></div>
            <p class="small muted">They can change the password after signing in.</p>`;
          $('.mf', m).innerHTML = '<button class="btn primary" data-act="closemodal">Done</button>';
        } else { closeModal(); toast('Saved'); }
      } catch (e) { err.textContent = friendlyErr(e); btn.disabled = false; btn.textContent = p ? 'Save' : 'Create login'; }
    });
  });
}
function openPassword() {
  openModal(`<div class="mh"><h2>Change your password</h2><button class="iconbtn" data-act="closemodal">${ICON.close}</button></div>
    <form class="mb" id="pw"><label class="f">New password<input type="password" id="pw1" autocomplete="new-password" minlength="8"></label>
    <label class="f">Type it again<input type="password" id="pw2" autocomplete="new-password"></label><div class="err" id="pw-err"></div></form>
    <div class="mf"><button class="btn" data-act="closemodal">Cancel</button><button class="btn primary" id="pw-save">Change password</button></div>`, m => {
    $('#pw1', m).focus();
    $('#pw-save', m).addEventListener('click', async () => {
      const a = $('#pw1', m).value, b = $('#pw2', m).value, err = $('#pw-err', m);
      if (a.length < 8) { err.textContent = 'Use at least 8 characters.'; return; }
      if (a !== b) { err.textContent = 'The two passwords don’t match.'; return; }
      const { error } = await sb.auth.updateUser({ password: a });
      if (error) { err.textContent = friendlyErr(error); return; }
      closeModal(); toast('Password changed');
    });
  });
}
function openAccount() {
  openModal(`<div class="mh"><h2>${esc(S.me.full_name || S.me.email)}</h2><button class="iconbtn" data-act="closemodal">${ICON.close}</button></div>
    <div class="mb"><div class="small muted">${esc(S.me.email || '')} · ${isAdmin() ? 'Admin' : 'User'}</div><div class="sync ${S.sync === 'live' ? '' : S.sync}">${S.sync === 'live' ? 'Live' : 'Connecting…'}</div></div>
    <div class="mf"><button class="btn" data-act="password">Change password</button><button class="btn" data-act="signout">Sign out</button></div>`);
}

/* ================= Import / export ================= */
function parseDelimited(text) {
  const delim = text.includes('\t') ? '\t' : ',';
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += ch; }
    else if (ch === '"' && cell === '') q = true;
    else if (ch === delim) { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.map(r => r.map(c => c.trim()));
}
const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
function parseDate(s) {
  s = String(s || '').trim(); let m;
  if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return `${m[1]}-${pad(+m[2])}-${pad(+m[3])}`;
  if ((m = s.match(/^(\d{1,2})[-\/. ]([A-Za-z]{3})[A-Za-z]*[-\/. ,]+(\d{2,4})$/))) { const mo = MONTHS[m[2].toLowerCase()]; if (mo) return `${m[3].length === 2 ? '20' + m[3] : m[3]}-${pad(mo)}-${pad(+m[1])}`; }
  if ((m = s.match(/^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{2,4})$/))) return `${m[3].length === 2 ? '20' + m[3] : m[3]}-${pad(+m[2])}-${pad(+m[1])}`;
  return null;
}
function mapStatus(s) {
  s = String(s || '').toLowerCase();
  if (!s) return null;
  if (/meeting\s*done|met\b/.test(s)) return 'mtg_done';
  if (/meeting\s*(sched|fix)/.test(s)) return 'mtg_sched';
  if (/no\s*req/.test(s)) return 'no_req';
  if (/not\s*interest/.test(s)) return 'not_interested';
  if (/not\s*answer|no\s*answer|nr\b/.test(s)) return 'not_answering';
  if (/no\s*response|not\s*reach|switch/.test(s)) return 'no_response';
  if (/call\s*back|callback/.test(s)) return 'callback';
  if (/opportun|interested/.test(s)) return /rating/.test(s) ? 'opp_rating' : 'opportunity';
  if (/proposal|term\s*sheet/.test(s)) return 'proposal';
  if (/follow|docs|document/.test(s)) return 'docs';
  if (/mandate|won|signed/.test(s)) return 'won';
  return null;
}
function headerMap(row) {
  const m = {};
  row.forEach((h, i) => {
    const x = h.toLowerCase();
    if (/company/.test(x)) m.company ??= i;
    else if (/person|contact name/.test(x)) m.person ??= i;
    else if (/designation|title/.test(x)) m.desig ??= i;
    else if (/contact\s*(number|no)|phone|mobile/.test(x)) m.phone ??= i;
    else if (/status/.test(x)) m.status ??= i;
    else if (/remark|next step|comment/.test(x)) m.remarks ??= i;
    else if (/date/.test(x)) m.date ??= i;
    else if (/city|location/.test(x)) m.city ??= i;
    else if (/sector|industry/.test(x)) m.sector ??= i;
    else if (/source/.test(x)) m.source ??= i;
  });
  return m;
}
function importPreview() {
  const rows = parseDelimited($('#imp-text').value || '');
  const hi = rows.findIndex(r => r.some(c => /company/i.test(c)));
  const out = $('#imp-out');
  if (hi < 0) { out.innerHTML = '<div class="err">Couldn’t find a header row with a “Company” column. Copy the header row along with the data.</div>'; return; }
  const hm = headerMap(rows[hi]); const g = (r, k) => hm[k] != null ? (r[hm[k]] || '').trim() : '';
  const items = []; const issues = [];
  rows.slice(hi + 1).forEach((r, i) => {
    const company = g(r, 'company'); if (!company) return;
    const it = { company, person: g(r, 'person').replace(/^(mr|ms|mrs|dr)\.?\s*/i, ''), desig: g(r, 'desig').replace(/,\s*$/, ''), phone: g(r, 'phone'),
      remarks: g(r, 'remarks'), city: g(r, 'city'), sector: g(r, 'sector'), source: g(r, 'source') };
    if (IMP.mode === 'calls') {
      it.date = parseDate(g(r, 'date')); it.outcome = mapStatus(g(r, 'status'));
      if (!it.date) issues.push(`Row ${hi + i + 2}: date “${g(r, 'date')}” not understood`);
      if (!it.outcome) issues.push(`Row ${hi + i + 2}: status “${g(r, 'status')}” not recognised`);
      if (!it.date || !it.outcome) return;
    }
    items.push(it);
  });
  const existing = new Set([...S.companies.values()].map(c => norm(c.name)));
  const newCos = new Set(items.filter(it => !existing.has(norm(it.company))).map(it => norm(it.company)));
  IMP.parsed = items;
  out.innerHTML = `<div class="note">${IMP.mode === 'calls' ? `<strong>${plural(items.length, 'call')}</strong> ready, across ${plural(new Set(items.map(x => norm(x.company))).size, 'company', 'companies')} (${newCos.size} new).`
    : `<strong>${plural(newCos.size, 'new company', 'new companies')}</strong> ready. ${items.length - [...items].filter(it => newCos.has(norm(it.company))).length} already in the CRM will be skipped.`}</div>
    ${issues.length ? `<div class="err" style="margin-top:8px">${plural(issues.length, 'row')} will be skipped:<br>${issues.slice(0, 8).map(esc).join('<br>')}${issues.length > 8 ? '<br>…' : ''}</div>` : ''}`;
  $('#imp-go').disabled = !items.length;
}
async function importGo() {
  const items = IMP.parsed; if (!items?.length) return;
  const btn = $('#imp-go'); btn.disabled = true; btn.textContent = 'Importing…';
  try {
    const byNameSel = $('#imp-by')?.value || S.me.full_name;
    const byProf = [...S.profiles.values()].find(p => p.full_name === byNameSel);
    const cos = new Map([...S.companies.values()].map(c => [norm(c.name), JSON.parse(JSON.stringify(c))]));
    const touched = new Set(); const newActs = []; let skipped = 0;
    const seen = new Set([...S.acts.values()].map(a => `${a.company_id}|${a.call_date}|${a.outcome}|${(a.remarks || '').slice(0, 60)}`));
    const sorted = [...items].sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
    for (const it of sorted) {
      const k = norm(it.company);
      let c = cos.get(k);
      if (IMP.mode === 'leads' && c) { skipped++; continue; }
      if (!c) { c = { id: uuid(), name: it.company, stage: 'new', contacts: [], source: it.source || (IMP.mode === 'leads' ? 'Rating action list' : 'Cold call'), city: it.city || null, sector: it.sector || null }; cos.set(k, c); }
      if (it.person || it.phone) {
        const ex = c.contacts.find(x => it.person ? norm(x.name) === norm(it.person) : x.phone === it.phone);
        if (ex) { if (it.desig) ex.designation = it.desig; if (it.phone) ex.phone = it.phone; }
        else c.contacts.push({ name: it.person, designation: it.desig, phone: it.phone, email: '' });
      }
      touched.add(k);
      if (IMP.mode === 'calls') {
        const sig = `${c.id}|${it.date}|${it.outcome}|${(it.remarks || '').slice(0, 60)}`;
        if (seen.has(sig)) { skipped++; continue; }
        seen.add(sig);
        c.stage = nextStage(c.stage, it.outcome);
        newActs.push({ id: uuid(), company_id: c.id, call_date: it.date, person: it.person, designation: it.desig, phone: it.phone, outcome: it.outcome,
          remarks: it.remarks, by_id: byProf?.id || null, by_name: byNameSel });
      }
    }
    const coRows = [...touched].map(k => { const { created_at, updated_at, ...r } = cos.get(k); return r; });
    for (let i = 0; i < coRows.length; i += 200) { const { error } = await sb.from('companies').upsert(coRows.slice(i, i + 200)); if (error) throw error; }
    for (let i = 0; i < newActs.length; i += 200) { const { error } = await sb.from('activities').insert(newActs.slice(i, i + 200)); if (error) throw error; }
    await loadAll();
    $('#imp-out').innerHTML = `<div class="note">Done. ${IMP.mode === 'calls' ? plural(newActs.length, 'call') + ' imported' : plural(coRows.length, 'company', 'companies') + ' added'}${skipped ? `, ${skipped} skipped as already present` : ''}.</div>`;
    $('#imp-text').value = ''; IMP.parsed = null;
  } catch (e) { $('#imp-out').innerHTML = `<div class="err">${esc(friendlyErr(e))}</div>`; }
  btn.textContent = 'Import';
}
function toCSV(head, rows) {
  const q = v => { const s = String(v ?? ''); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  return '\ufeff' + [head, ...rows].map(r => r.map(q).join(',')).join('\r\n');
}
function download(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
function exportCalls(all) {
  const rows = all ? [...S.acts.values()].sort((a, b) => a.call_date.localeCompare(b.call_date)) : filteredCalls();
  download(`AAS-calls-${today()}.csv`, toCSV(['Date', 'Company', 'Person', 'Designation', 'Contact number', 'Status', 'Remarks / next step', 'Profile shared', 'Follow-up', 'Follow-up time', 'Logged by'],
    rows.map(a => [a.call_date, S.companies.get(a.company_id)?.name, a.person, a.designation, a.phone, OUT[a.outcome]?.label, a.remarks, SHARED[a.profile_shared || ''], a.follow_up, a.follow_up_time, byName(a)])));
}
function exportCompanies() {
  const la = lastActsMap(); const cc = callCount();
  download(`AAS-companies-${today()}.csv`, toCSV(['Company', 'Type', 'Stage', 'Requirement', 'Amount (Rs Cr)', 'Existing bankers', 'Sector', 'City', 'Source', 'Contacts', 'Last call', 'Last status', 'Next follow-up', 'Meeting', 'Calls', 'Notes'],
    [...S.companies.values()].sort((a, b) => a.name.localeCompare(b.name)).map(c => [c.name, CAT[catOf(c)].label, STG[c.stage]?.label, c.requirement, c.amount_cr, c.banks, c.sector, c.city, c.source,
      (c.contacts || []).map(p => [p.name, p.designation, p.phone, p.email].filter(Boolean).join(' / ')).join('; '), la.get(c.id)?.call_date, OUT[la.get(c.id)?.outcome]?.label, c.next_follow_up, c.meeting_date, cc.get(c.id) || 0, c.notes])));
}

/* ================= Toast & actions ================= */
let toastT;
function toast(msg, bad = false) {
  $('.toast')?.remove(); clearTimeout(toastT);
  document.body.insertAdjacentHTML('beforeend', `<div class="toast ${bad ? 'bad' : ''}" role="status">${esc(msg)}</div>`);
  toastT = setTimeout(() => $('.toast')?.remove(), bad ? 5000 : 2400);
}
async function copyText(t) {
  try { await navigator.clipboard.writeText(t); toast('Copied'); }
  catch (e) { const ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); toast('Copied'); } catch (_) { toast('Copy failed. Select the text and copy it.', true); } ta.remove(); }
}
function nextWorkday(s) { let d = addDays(s, 1); for (let i = 0; i < 7 && !isWorkday(d); i++) d = addDays(d, 1); return d; }

document.addEventListener('click', async e => {
  const qd = e.target.closest('[data-qd]');
  if (qd) { const inp = document.getElementById(qd.dataset.qd); if (inp) inp.value = qd.dataset.d; return; }
  const el = e.target.closest('[data-act]'); if (!el) return;
  const act = el.dataset.act, id = el.dataset.id;
  if (act === 'copy') { e.stopPropagation(); return copyText(el.dataset.text); }
  if (e.target.closest('a.wa')) return;
  switch (act) {
    case 'log': e.preventDefault(); return openLog({ companyId: el.dataset.co || null });
    case 'editcall': return openLog({ actId: id });
    case 'open': closeModal(); $('#gs-res') && ($('#gs-res').hidden = true); return openDrawer(id);
    case 'closedrawer': return closeDrawer();
    case 'closemodal': return closeModal();
    case 'newco': $('#gs-res') && ($('#gs-res').hidden = true); return openCompanyForm(null, el.dataset.name || '', el.dataset.cat || 'client');
    case 'netlog': return openLog({ category: UI.network.cat || 'bank' });
    case 'netmove': {
      const sel = document.getElementById('nm-' + id); el.disabled = true;
      try { await patchCompany(id, { category: sel.value }); toast(`Moved to Banks & network as ${CAT[sel.value].label}`); }
      catch (err) { el.disabled = false; fail(/category/.test(err.message || '') ? 'The database needs one update first. Run supabase/05_banks_network.sql in Supabase.' : err); }
      return;
    }
    case 'netmoveall': {
      const ids = $$('[id^="nm-"]').map(x => [x.id.slice(3), x.value]); el.disabled = true; el.textContent = 'Moving…'; let n = 0;
      try { for (const [cid, k] of ids) { await patchCompany(cid, { category: k }); n++; } toast(`${plural(n, 'name')} moved to Banks & network`); }
      catch (err) { el.disabled = false; el.textContent = 'Move all as shown'; fail(/category/.test(err.message || '') ? 'The database needs one update first. Run supabase/05_banks_network.sql in Supabase.' : err); }
      return;
    }
    case 'netkeep': { const k = keptClient(); k.add(id); try { localStorage.setItem('aas.keepClient', JSON.stringify([...k])); } catch (e) { /* ignore */ } return VIEWS.network.body(); }
    case 'netcat': UI.network.cat = el.dataset.k; $$('[data-act="netcat"]').forEach(b => b.classList.toggle('on', b === el)); return VIEWS.network.body();
    case 'editco': return openCompanyForm(id);
    case 'delco-ask': $('#drawer').dataset.confirm = '1'; return renderDrawer();
    case 'delco-cancel': $('#drawer').dataset.confirm = ''; return renderDrawer();
    case 'delco': try { await delRow('companies', id); [...S.acts.values()].filter(a => a.company_id === id).forEach(a => S.acts.delete(a.id)); S.companies.delete(id); closeDrawer(); scheduleRender(); toast('Company deleted'); } catch (err) { fail(err); } return;
    case 'delcall-ask': $('#lc-delwrap').innerHTML = '<span class="row small">Delete this call? <button class="btn sm danger solid" data-act="delcall">Delete</button><button class="btn sm" data-act="delcall-no">Keep</button></span>'; return;
    case 'delcall-no': $('#lc-delwrap').innerHTML = '<button class="btn ghost danger" data-act="delcall-ask">Delete call</button>'; return;
    case 'delcall': { const aid = $$('#modal')[0] && [...S.acts.values()].find(a => a.id === currentActId()); if (!aid) return; try { await delRow('activities', aid.id); S.acts.delete(aid.id); closeModal(); scheduleRender(); toast('Call deleted'); } catch (err) { fail(err); } return; }
    case 'snooze': { const c = S.companies.get(id); try { await patchCompany(id, { next_follow_up: nextWorkday(c.next_follow_up && c.next_follow_up > today() ? c.next_follow_up : today()) }); toast('Moved to next working day'); } catch (err) { fail(err); } return; }
    case 'fudone': try { await patchCompany(id, { next_follow_up: null, next_follow_up_time: null, follow_up_note: null }); toast('Follow-up cleared'); } catch (err) { fail(err); } return;
    case 'settom': try { await patchCompany(id, { next_follow_up: nextWorkday(today()) }); toast('Follow-up set'); } catch (err) { fail(err); } return;
    case 'mtgclear': try { await patchCompany(id, { meeting_date: null, meeting_time: null }); toast('Meeting removed'); } catch (err) { fail(err); } return;
    case 'cr': UI.calls.range = el.dataset.k; $$('[data-act="cr"]').forEach(b => b.classList.toggle('on', b === el)); $('#cr-dates').hidden = UI.calls.range !== 'custom'; return VIEWS.calls.body();
    case 'rm': UI.reports.mode = el.dataset.k; $$('[data-act="rm"]').forEach(b => b.classList.toggle('on', b === el)); return VIEWS.reports.body();
    case 'rp': { const k = +el.dataset.k; const r = UI.reports; r.anchor = k === 0 ? today() : (r.mode === 'month' ? addMonths(monthStart(r.anchor), k) : addDays(r.anchor, 7 * k)); return VIEWS.reports.body(); }
    case 'copysum': return copyText(summaryText());
    case 'openlead': return openLead(id);
    case 'leadlog': try { const c = await ensureLeadCompany(S.leads.get(id)); closeModal(); openLog({ companyId: c.id }); } catch (err) { fail(err); } return;
    case 'leadco': { const c = leadCompany(S.leads.get(id)); if (c) openDrawer(c.id); return; }
    case 'leaddrop': try { await patchLead(id, { dropped: true }); closeDrawer(); toast('Removed from the list. Find it under “Not relevant” if needed.'); } catch (err) { fail(err); } return;
    case 'showdropped': UI.leads.status = 'dropped'; $('#ld-st').value = 'dropped'; return VIEWS.leads.body();
    case 'mergedupes': { el.disabled = true; el.textContent = 'Merging…'; try { const r = await mergeBatchDupes(id); scheduleRender(); toast(`Merged ${plural(r.companies, 'company', 'companies')}. ${r.removed} extra rows removed.`); } catch (err) { fail(err); el.disabled = false; el.textContent = 'Merge into one lead per company'; } return; }
    case 'showcalled': UI.leads.status = 'called'; $('#ld-st').value = 'called'; return VIEWS.leads.body();
    case 'leaddel-ask': $('#ld-del').innerHTML = `<span class="small">Remove this lead from BD Desk?</span> <button class="btn sm danger solid" data-act="leaddel" data-id="${id}">Remove</button>`; return;
    case 'leaddel': try { await delRow('leads', id); S.leads.delete(id); closeDrawer(); scheduleRender(); toast('Lead deleted'); } catch (err) { fail(err); } return;
    case 'leadrestore': try { await patchLead(id, { dropped: false }); toast('Lead restored'); } catch (err) { fail(err); } return;
    case 'ovp': UI.overview.period = el.dataset.k; return adminOverview();
    case 'ovbatch': UI.leads.who = ''; UI.leads.batch = id; location.hash = 'leads'; return;
    case 'batch': UI.leads.batch = id; return VIEWS.leads.body();
    case 'lpri': UI.leads.pri = el.dataset.k; $$('[data-act="lpri"]').forEach(b => b.classList.toggle('on', b === el)); return VIEWS.leads.body();
    case 'uploadleads': return openLeadUpload();
    case 'delbatch-ask': el.parentElement.innerHTML = `<span class="small">Delete this batch and its leads? Companies and calls stay.</span> <button class="btn sm danger solid" data-act="delbatch" data-id="${id}">Delete</button> <button class="btn sm" data-act="delbatch-no">Keep</button>`; return;
    case 'delbatch-no': return VIEWS.leads.body();
    case 'delbatch': try { await delRow('lead_batches', id); S.batches.delete(id); [...S.leads.values()].filter(l => l.batch_id === id).forEach(l => S.leads.delete(l.id)); UI.leads.batch = ''; scheduleRender(); toast('Batch deleted'); } catch (err) { fail(err); } return;
    case 'export-calls': return exportCalls(false);
    case 'export-calls-all': return exportCalls(true);
    case 'export-cos': return exportCompanies();
    case 'newuser': return openUserForm();
    case 'edituser': return openUserForm(id);
    case 'password': closeModal(); return openPassword();
    case 'account': return openAccount();
    case 'signout': closeModal(); await sb?.auth.signOut(); if (!sb) location.reload(); return;
    case 'impmode': return setImpMode(el.dataset.k);
    case 'imppreview': return importPreview();
    case 'impgo': return importGo();
    case 'savesettings': {
      const target = Math.max(1, parseInt($('#st-target').value, 10) || 10);
      const workdays = $$('.st-wd').filter(i => i.checked).map(i => +i.value);
      const bad = []; const holidays = $('#st-hol').value.split(/\n+/).map(s => s.trim()).filter(Boolean).map(s => { const d = parseDate(s); if (!d) bad.push(s); return d; }).filter(Boolean);
      if (bad.length) return toast(`Couldn't read: ${bad.join(', ')}. Use dd-mm-yyyy.`, true);
      const { data, error } = await sb.from('settings').update({ daily_target: target, workdays, holidays }).eq('id', 1).select().single();
      if (error) return fail(error);
      S.settings = data; toast('Settings saved'); return;
    }
  }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { if ($('#modal')) closeModal(); else if (S.drawerId || S.leadId) closeDrawer(); }
});

boot().catch(e => { root().innerHTML = `<div class="setupcard">${wordmark()}<h2>Couldn't start</h2><p>${esc(e.message || e)}</p></div>`; });
})();
