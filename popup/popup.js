// SPDX-License-Identifier: AGPL-3.0-only
// SPDX-FileCopyrightText: 2026 ExtraTunnel (Someet Shende, Shivansh Dwivedi)
// The switch: on/off, connection status, counts for the tab in front, and the two settings.
// Also used as the full settings page (opened in a tab).
(async () => {
  const S = globalThis.ET_SHARED;
  const $ = (id) => document.getElementById(id);
  const bg = (msg) => chrome.runtime.sendMessage(msg).catch(() => null);
  const isPage = !!(await chrome.tabs.getCurrent().catch(() => null));
  document.body.className = isPage ? 'page' : 'popup';

  let state = null, tab = null, info = null, extraSites = [];

  async function loadState(fresh) {
    const r = await bg({ type: 'state:get', fresh: !!fresh });
    if (r && r.ok) state = r.state;
    render();
  }
  async function loadTab() {
    if (isPage) return;
    [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    info = null;
    if (tab && tab.id != null) info = await chrome.tabs.sendMessage(tab.id, { type: 'tab:state' }).catch(() => null);
    render();
  }
  async function loadSites() {
    const r = await bg({ type: 'sites:get' });
    extraSites = (r && r.extraSites) || [];
    const list = $('sites');
    list.replaceChildren();
    for (const host of (r && r.builtin) || []) {
      const li = document.createElement('li');
      li.append(host, Object.assign(document.createElement('span'), { className: 'note', textContent: 'built in' }));
      list.append(li);
    }
    for (const origin of extraSites) {
      const li = document.createElement('li');
      const remove = Object.assign(document.createElement('button'), { className: 'btn quiet', type: 'button', textContent: 'Remove' });
      remove.addEventListener('click', async () => { await bg({ type: 'site:set', origin, on: false }); loadSites(); });
      li.append(origin, remove);
      list.append(li);
    }
    render();
  }

  function tabOrigin() {
    try {
      const url = new URL(tab.url);
      return /^https?:$/.test(url.protocol) ? url : null;
    } catch { return null; }
  }

  function render() {
    if (!state) return;
    document.documentElement.dataset.theme = state.theme;
    $('theme').setAttribute('aria-pressed', String(state.theme === 'light'));
    $('switch').setAttribute('aria-pressed', String(state.enabled));
    $('switch').disabled = state.lockOn;
    $('lock').hidden = !state.lockOn;

    const where = state.local ? 'on this device' : 'inside your company';
    const status = $('status');
    if (!state.enabled) {
      status.dataset.tone = 'warn';
      $('status-title').textContent = 'Off';
      $('status-text').textContent = 'ChatGPT, Claude and Gemini are blocked in this browser until you turn ExtraTunnel on.';
    } else if (state.setup) {
      status.dataset.tone = 'warn';
      $('status-title').textContent = 'Set up';
      $('status-text').textContent = 'Finish setup to protect your chats. Until then ChatGPT, Claude and Gemini work as normal, and what you type is not sealed.';
    } else if (state.connected) {
      status.dataset.tone = 'ok';
      $('status-title').textContent = 'Connected';
      $('status-text').textContent = (state.user ? 'Signed in as ' + state.user + '. ' : '') + 'Private details stay ' + where + '.' +
        (state.mode && state.mode !== 'strict' ? ' This token seals in the lighter "' + state.mode + '" mode, meant for coding tools. For chat, create a token with the chat profile.' : '');
    } else {
      status.dataset.tone = 'warn';
      $('status-title').textContent = state.reason === 'starting' ? 'Checking…' : 'Not connected';
      $('status-text').textContent = state.reason === 'starting' ? '' : state.reasonText + ' Until then, nothing can be sent to an AI site.';
    }
    $('allow').hidden = !(state.enabled && state.reason === 'permission');

    if (!$('gateway').matches(':focus') && !$('gateway').dataset.dirty) $('gateway').value = state.gatewayUrl;
    $('gateway').disabled = state.managed.gatewayUrl;
    $('token').disabled = state.managed.token;
    $('token').placeholder = state.managed.token ? 'Set by your IT team' : state.hasToken ? 'Saved (' + state.tokenHint + '). Paste a new one to replace it.' : 'et_…';
    $('managed').hidden = !(state.managed.gatewayUrl || state.managed.token);
    $('save').hidden = state.managed.gatewayUrl && state.managed.token;
    if (!$('settings').dataset.touched) $('settings').open = isPage || !state.hasToken || (state.enabled && !state.connected && state.reason !== 'starting');
    $('version').textContent = 'Version ' + state.appVersion;

    if (isPage) return;
    const url = tab && tabOrigin();
    $('tab-on').hidden = !info;
    $('tab-off').hidden = !!info;
    if (info) {
      $('tab-title').textContent = 'This tab · ' + (info.builtin ? info.site : url ? url.host : info.site);
      $('n-details').textContent = info.details;
      $('n-details-label').textContent = (info.details === 1 ? 'detail kept ' : 'details kept ') + where;
      $('n-messages').textContent = info.messages;
      $('receipt').hidden = !info.receipt;
      if (info.receipt) {
        $('receipt').replaceChildren(Object.assign(document.createElement('b'), { textContent: 'Receipt ' + info.receipt.n }),
          ' for the last message. ' + (info.last === 1 ? '1 detail was' : info.last + ' details were') + ' kept back.');
      }
      $('stopped').hidden = !info.stopped && !info.flags;
      $('stopped').textContent = info.stopped ? 'Blocked: the last message on this tab was not sent.'
        : info.flags ? 'The last reply has ' + (info.flags === 1 ? 'a placeholder' : info.flags + ' placeholders') + ' ExtraTunnel does not know. Check the marked text.' : '';
      $('view').setAttribute('aria-pressed', String(!!info.aiView));
      $('unprotect-row').hidden = info.builtin;
    } else {
      $('tab-title').textContent = 'This tab';
      const builtin = url && S.BUILTIN_SITES[url.hostname];
      const added = url && extraSites.includes(url.origin);
      $('protect').hidden = !url || builtin || added;
      $('reload').hidden = !(builtin || added);
      $('tab-off-text').textContent = builtin || added ? 'Reload this page so ExtraTunnel can start protecting it.'
        : url ? 'ExtraTunnel does not cover ' + url.host + '. If this is a chat site you use for work, you can add it.'
          : 'Open ChatGPT, Claude or Gemini to use ExtraTunnel.';
    }
  }

  // ---------------------------------------------------------------- actions
  $('switch').addEventListener('click', async () => {
    if (!state || state.lockOn) return;
    await bg({ type: 'enabled:set', enabled: !state.enabled });
    await loadState();
    loadTab();
  });
  $('view').addEventListener('click', async () => {
    if (!tab || !info) return;
    await chrome.tabs.sendMessage(tab.id, { type: 'tab:view', ai: !info.aiView }).catch(() => null);
    loadTab();
  });
  $('settings').addEventListener('toggle', () => { $('settings').dataset.touched = '1'; });
  $('gateway').addEventListener('input', () => { $('gateway').dataset.dirty = '1'; });

  $('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const result = $('save-result');
    const gateway = state.managed.gatewayUrl ? state.gatewayUrl : S.normaliseGateway($('gateway').value);
    if (!gateway) { result.className = 'note warn'; result.textContent = S.gatewayProblem($('gateway').value); return; }
    // Asking for permission has to happen straight away, while the click still counts.
    const granted = await chrome.permissions.request({ origins: [S.originPattern(gateway)] }).catch(() => false);
    const changes = {};
    if (!state.managed.gatewayUrl) changes.gatewayUrl = gateway;
    const token = $('token').value.trim();
    if (token && !state.managed.token) {
      if (!token.startsWith('et_')) { result.className = 'note warn'; result.textContent = 'A token starts with et_'; return; }
      changes.token = token;
    }
    result.className = 'note'; result.textContent = 'Checking…';
    await chrome.storage.local.set(changes);
    $('token').value = '';
    delete $('gateway').dataset.dirty;
    const r = await bg({ type: 'recheck' });
    if (r && r.ok) state = r.state;
    render();
    result.className = state.connected ? 'note' : 'note warn';
    result.textContent = state.connected ? 'Connected.' : !state.enabled ? 'Saved. ExtraTunnel is off.' : !granted ? 'Saved, but the browser was not allowed to reach that address.' : 'Saved, but not connected.';
  });
  $('allow-btn').addEventListener('click', async () => {
    await chrome.permissions.request({ origins: [S.originPattern(state.gatewayUrl)] }).catch(() => false);
    const r = await bg({ type: 'recheck' });
    if (r && r.ok) state = r.state;
    render();
  });

  $('protect').addEventListener('click', async () => {
    const url = tabOrigin();
    if (!url) return;
    const ok = await chrome.permissions.request({ origins: [S.originPattern(url.origin)] }).catch(() => false);
    if (!ok) return;
    await bg({ type: 'site:set', origin: url.origin, on: true });
    await chrome.tabs.reload(tab.id);
    window.close();
  });
  $('unprotect').addEventListener('click', async () => {
    if (!info) return;
    await bg({ type: 'site:set', origin: info.origin, on: false });
    await chrome.tabs.reload(tab.id);
    window.close();
  });
  $('reload').addEventListener('click', async () => { await chrome.tabs.reload(tab.id); window.close(); });
  $('theme').addEventListener('click', async () => {
    await chrome.storage.local.set({ theme: state.theme === 'light' ? 'dark' : 'light' });
    const r = await bg({ type: 'recheck' });
    if (r && r.ok) state = r.state;
    render();
  });
  $('open-app').addEventListener('click', () => chrome.tabs.create({ url: state ? state.gatewayUrl : S.DEFAULT_GATEWAY }));
  $('open-settings').addEventListener('click', () => chrome.runtime.openOptionsPage());

  chrome.runtime.onMessage.addListener((msg) => { if (msg && msg.type === 'state:changed') loadState(); });
  await loadState();
  await loadSites();
  await loadTab();
  loadState(true);
})();
