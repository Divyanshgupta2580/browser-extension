// SPDX-License-Identifier: AGPL-3.0-only
// SPDX-FileCopyrightText: 2026 ExtraTunnel (Someet Shende, Shivansh Dwivedi)
// ExtraTunnel background worker.
// The only part of the extension that talks to the network, and it talks to one place: the
// gateway address the user (or company policy) configured. The token never leaves this worker.
if (typeof importScripts === 'function') importScripts('lib/shared.js', 'lib/colors.gen.js');

const S = globalThis.ET_SHARED;
const HEARTBEAT_ALARM = 'et-heartbeat';
const HEARTBEAT_MS = 20000;          // the gateway wants one at least every 45 s
const SEP = '\n@@et-sep@@\n';        // joins several placeholders into one unseal call

let config = S.effectiveConfig({}, {});
let configLoaded = null;
let health = { connected: false, reason: 'starting', user: null, mode: null, version: null, checkedAt: 0 };
let checking = null;
let configVersion = 0;
const ports = new Set();

// --------------------------------------------------------------------------- settings
async function readManaged() {
  try { return await chrome.storage.managed.get(null); } catch { return {}; }   // no policy on this machine
}
async function loadConfig() {
  const [local, managed] = await Promise.all([
    chrome.storage.local.get(['enabled', 'gatewayUrl', 'token', 'theme']), readManaged()]);
  config = S.effectiveConfig(local, managed);
  configVersion++;
  return config;
}
function ready() {
  configLoaded ||= loadConfig();
  return configLoaded;
}

/** A person's own install with no token yet: it warns instead of stopping sends (managed installs stay closed). */
const settingUp = () => config.enabled && !config.token && !config.managed.any;

function publicState() {
  return {
    ready: true, enabled: config.enabled, lockOn: config.lockOn, connected: config.enabled && health.connected,
    reason: config.enabled ? health.reason : 'off', user: health.user, mode: health.mode,
    local: S.isLocalGateway(config.gatewayUrl), theme: config.theme, setup: settingUp(),
  };
}
function fullState() {
  return {
    ...publicState(), gatewayUrl: config.gatewayUrl, managed: config.managed, hasToken: !!config.token,
    tokenHint: config.token ? config.token.slice(0, 6) + '…' : '', version: health.version,
    reasonText: S.REASONS[config.enabled ? health.reason : 'off'] || '', appVersion: chrome.runtime.getManifest().version,
  };
}

function broadcast() {
  const state = publicState();
  for (const port of ports) {
    try { port.postMessage({ type: 'state', state }); } catch { ports.delete(port); }
  }
  chrome.runtime.sendMessage({ type: 'state:changed' }).catch(() => {});      // an open popup, if any
  const text = !config.enabled ? 'OFF' : state.connected ? '' : '!';
  chrome.action.setBadgeText({ text });
  if (text) {
    chrome.action.setBadgeBackgroundColor({ color: globalThis.ET_COLORS.accent });
    chrome.action.setBadgeTextColor?.({ color: globalThis.ET_COLORS.bg });
  }
  chrome.action.setTitle({
    title: !config.enabled ? 'ExtraTunnel is off. AI sites are blocked.'
      : state.connected ? 'ExtraTunnel is on'
        : state.setup ? 'ExtraTunnel is not set up yet. Chats are not sealed until you add a token.'
          : 'ExtraTunnel is on, but not connected. Nothing can be sent.',
  });
}

// --------------------------------------------------------------------------- the gateway
async function gateway(path, body, timeoutMs) {
  await ready();
  if (config.gatewayInvalid) return { ok: false, kind: 'address' };
  if (!config.token) return { ok: false, kind: 'setup' };
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  let res;
  try {
    res = await fetch(config.gatewayUrl + path, {
      method: body ? 'POST' : 'GET',
      headers: { Authorization: 'Bearer ' + config.token, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      credentials: 'omit', cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer', signal: ctl.signal,
    });
  } catch (err) {
    if (ctl.signal.aborted) return { ok: false, kind: 'timeout' };
    const allowed = await chrome.permissions.contains({ origins: [S.originPattern(config.gatewayUrl)] }).catch(() => true);
    return { ok: false, kind: allowed ? 'unreachable' : 'permission' };
  } finally {
    clearTimeout(timer);
  }
  let data = null;
  try { data = await res.json(); } catch { /* not JSON */ }
  if (res.status === 401 || res.status === 403) return { ok: false, kind: 'auth' };
  if (res.status === 422) return { ok: false, kind: 'blocked', receipt: data && data.receipt };
  if (!res.ok || !data) return { ok: false, kind: 'error', status: res.status };
  return { ok: true, data };
}

async function check() {
  if (checking) return checking;
  checking = (async () => {
    await ready();
    const before = JSON.stringify(publicState());
    const version = configVersion;
    if (!config.enabled) {
      health = { ...health, connected: false, reason: 'off', checkedAt: Date.now() };
    } else {
      const r = await gateway('/api/x/status', null, 6000);
      health = r.ok && r.data.ok
        ? { connected: true, reason: 'ok', user: r.data.user, mode: r.data.mode, version: r.data.version, checkedAt: Date.now() }
        : { connected: false, reason: r.ok ? 'error' : r.kind, user: null, mode: null, version: null, checkedAt: Date.now() };
    }
    if (version !== configVersion) { checking = null; return check(); }      // settings changed meanwhile
    if (JSON.stringify(publicState()) !== before) broadcast();
    return health;
  })().finally(() => { checking = null; });
  return checking;
}
function checkIfStale() {
  if (Date.now() - health.checkedAt >= HEARTBEAT_MS - 1000) check();
}

// --------------------------------------------------------------------------- conversations
// A new chat has no id in its address until after the first message. The page starts it under a
// temporary name and tells us the real id when it appears, so the same gateway mapping carries on.
// Only ids are stored here, never text.
let convQueue = Promise.resolve();
function withConvs(fn) {
  const run = convQueue.then(async () => {
    const got = await chrome.storage.local.get(['convAlias', 'convGuided']);
    const store = { alias: got.convAlias || {}, guided: got.convGuided || {} };
    const out = await fn(store);
    if (store.dirty) {
      for (const key of ['alias', 'guided']) {
        const names = Object.keys(store[key]);
        if (names.length > 600) for (const n of names.slice(0, names.length - 500)) delete store[key][n];
      }
      await chrome.storage.local.set({ convAlias: store.alias, convGuided: store.guided });
    }
    return out;
  });
  convQueue = run.catch(() => {});
  return run;
}
const cleanId = (id) => String(id || '').replace(/[^A-Za-z0-9_.-]/g, '_').slice(0, 64) || 'default';
function hostOf(sender) {
  try { return new URL(sender.url || sender.tab.url).host; } catch { return 'unknown'; }
}
/** The conversation name sent to the gateway always starts with the page's own host. */
const convKey = (sender, id) => hostOf(sender) + ':' + cleanId(id);

// --------------------------------------------------------------------------- unsealing in batches
async function unsealTokens(conversation, tokens) {
  const r = await gateway('/api/x/unseal', { text: tokens.join(SEP), conversation }, 10000);
  if (!r.ok) return r;
  const parts = String(r.data.text ?? '').split(SEP);
  if (parts.length !== tokens.length) {
    if (tokens.length === 1) return { ok: false, kind: 'error' };
    const each = await Promise.all(tokens.map((t) => unsealTokens(conversation, [t])));
    const bad = each.find((e) => !e.ok);
    return bad || { ok: true, results: each.map((e) => e.results[0]) };
  }
  const unknown = new Set(r.data.unknown || []);
  return {
    ok: true,
    results: tokens.map((token, i) => {
      const inner = token.slice(1, -1).trim();
      if (inner.startsWith('=')) {
        return parts[i] === '[could not compute]' ? { status: 'failed', text: parts[i] } : { status: 'computed', text: parts[i] };
      }
      return parts[i] === token || unknown.has(inner) ? { status: 'unknown', text: token } : { status: 'restored', text: parts[i] };
    }),
  };
}

// --------------------------------------------------------------------------- extra sites (the generic adapter)
const CONTENT_JS = chrome.runtime.getManifest().content_scripts[0].js;
const CONTENT_CSS = chrome.runtime.getManifest().content_scripts[0].css;
const PAGE_JS = chrome.runtime.getManifest().content_scripts[1].js;

let siteQueue = Promise.resolve();
/** Bring the registered page scripts in line with the list of added sites. One run at a time. */
function syncSites() {
  siteQueue = siteQueue.then(registerSites, registerSites);
  return siteQueue;
}
async function registerSites() {
  const { extraSites = [] } = await chrome.storage.local.get('extraSites');
  const mine = (await chrome.scripting.getRegisteredContentScripts()).filter((s) => s.id.startsWith('et-site-'));
  if (mine.length) await chrome.scripting.unregisterContentScripts({ ids: mine.map((s) => s.id) });
  const scripts = [];
  for (const origin of extraSites) {
    const pattern = S.originPattern(origin);
    if (!(await chrome.permissions.contains({ origins: [pattern] }).catch(() => false))) continue;
    const id = 'et-site-' + origin.replace(/[^a-z0-9]/gi, '-');
    scripts.push({ id, matches: [pattern], js: CONTENT_JS, css: CONTENT_CSS, runAt: 'document_start', persistAcrossSessions: true });
    scripts.push({ id: id + '-page', matches: [pattern], js: PAGE_JS, runAt: 'document_start', world: 'MAIN', persistAcrossSessions: true });
  }
  if (scripts.length) await chrome.scripting.registerContentScripts(scripts);
}
async function setSite(origin, on) {
  let url;
  try { url = new URL(origin); } catch { return { ok: false }; }
  if (!/^https?:$/.test(url.protocol) || S.BUILTIN_SITES[url.hostname]) return { ok: false };
  const { extraSites = [] } = await chrome.storage.local.get('extraSites');
  const next = extraSites.filter((o) => o !== url.origin);
  if (on) next.push(url.origin);
  await chrome.storage.local.set({ extraSites: next });
  await syncSites();
  return { ok: true, extraSites: next };
}

// --------------------------------------------------------------------------- messages
async function setEnabled(enabled) {
  await ready();
  if (config.lockOn && !enabled) return { ok: false, kind: 'locked' };
  await chrome.storage.local.set({ enabled: !!enabled });
  await loadConfig();
  health.checkedAt = 0;
  await check();
  broadcast();
  return { ok: true };
}

async function handle(msg, sender) {
  await ready();
  const fromPage = !!sender.tab && !String(sender.url || '').startsWith(chrome.runtime.getURL(''));
  switch (msg.type) {
    case 'seal': {
      if (!config.enabled) return { ok: false, kind: 'off' };
      const text = String(msg.text ?? '');
      const r = await gateway('/api/x/seal', {
        text, conversation: convKey(sender, msg.conversation), site: hostOf(sender), guide: !!msg.guide }, 20000);
      if (!r.ok) { health.checkedAt = 0; check(); return { ...r, message: S.REASONS[r.kind] }; }
      const d = r.data;
      if (typeof d.text !== 'string' || !Array.isArray(d.items)) return { ok: false, kind: 'error', message: S.REASONS.error };
      if (!health.connected) check();
      return { ok: true, text: d.text, items: d.items, counts: d.counts || {}, guide: d.guide || '', receipt: d.receipt || null };
    }
    case 'unseal': {
      if (!config.enabled) return { ok: false, kind: 'off' };
      const tokens = (msg.tokens || []).slice(0, 60).map(String);
      if (!tokens.length) return { ok: true, results: [] };
      return unsealTokens(convKey(sender, msg.conversation), tokens);
    }
    case 'unseal:text': {
      if (!config.enabled) return { ok: false, kind: 'off' };
      const r = await gateway('/api/x/unseal', { text: String(msg.text ?? ''), conversation: convKey(sender, msg.conversation) }, 10000);
      return r.ok ? { ok: true, text: String(r.data.text ?? ''), unknown: r.data.unknown || [] } : { ...r, message: S.REASONS[r.kind] };
    }
    case 'conv:resolve':
      return withConvs((store) => {
        const full = convKey(sender, msg.id);
        const key = store.alias[full] || full;
        return { ok: true, conversation: key.slice(hostOf(sender).length + 1), guided: !!store.guided[key] };
      });
    case 'conv:alias':
      return withConvs((store) => {
        store.alias[convKey(sender, msg.id)] = convKey(sender, msg.to);
        store.dirty = true;
        return { ok: true };
      });
    case 'conv:guided':
      return withConvs((store) => {
        store.guided[convKey(sender, msg.conversation)] = Date.now();
        store.dirty = true;
        return { ok: true };
      });
    case 'enabled:set':
      if (fromPage && !msg.enabled) return { ok: false, kind: 'error' };   // a page may turn protection on (block screen), never off
      return setEnabled(msg.enabled);
    case 'state:get':
      if (fromPage) return { ok: true, state: publicState() };
      if (msg.fresh) { health.checkedAt = 0; await check(); }
      return { ok: true, state: fullState() };
  }
  if (fromPage) return { ok: false, kind: 'error' };          // the rest is for the popup and settings page only
  switch (msg.type) {
    case 'recheck':
      await loadConfig(); health.checkedAt = 0; await check(); broadcast();
      return { ok: true, state: fullState() };
    case 'site:set':
      return setSite(msg.origin, msg.on);
    case 'sites:get':
      return { ok: true, extraSites: (await chrome.storage.local.get('extraSites')).extraSites || [], builtin: Object.keys(S.BUILTIN_SITES) };
  }
  return { ok: false, kind: 'error' };
}

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (sender.id !== chrome.runtime.id || !msg || typeof msg.type !== 'string' || msg.type === 'state:changed') return false;
  handle(msg, sender).then(reply, (err) => reply({ ok: false, kind: 'error', message: String(err && err.message || err) }));
  return true;
});

// Each protected tab keeps a line open. It carries state changes to the page, and its pings keep
// this worker awake so the heartbeat does not lapse while someone is on an AI site.
chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== 'et-tab' || port.sender?.id !== chrome.runtime.id) return;
  ports.add(port);
  port.onDisconnect.addListener(() => ports.delete(port));
  port.onMessage.addListener(() => checkIfStale());
  ready().then(() => { try { port.postMessage({ type: 'state', state: publicState() }); } catch { /* tab went away */ } });
  checkIfStale();
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'managed' || (area === 'local' && ['enabled', 'gatewayUrl', 'token', 'theme'].some((k) => k in changes))) {
    configLoaded = loadConfig();
    configLoaded.then(async () => { health.checkedAt = 0; await check(); broadcast(); });
  }
  if (area === 'local' && 'extraSites' in changes) syncSites().catch(() => {});
});
chrome.permissions.onAdded?.addListener(() => { syncSites().catch(() => {}); health.checkedAt = 0; check(); });
chrome.permissions.onRemoved?.addListener(() => { syncSites().catch(() => {}); });

chrome.alarms.onAlarm.addListener((alarm) => { if (alarm.name === HEARTBEAT_ALARM) check(); });

function start() {
  // Keep the token and settings out of reach of web pages' renderer processes.
  chrome.storage.local.setAccessLevel?.({ accessLevel: 'TRUSTED_CONTEXTS' }).catch(() => {});
  chrome.alarms.create(HEARTBEAT_ALARM, { periodInMinutes: 0.5 });
  ready().then(() => check()).then(broadcast);
}
chrome.runtime.onInstalled.addListener(() => { syncSites().catch(() => {}); });
chrome.runtime.onStartup.addListener(() => {});
setInterval(() => check(), HEARTBEAT_MS);
start();
