// SPDX-License-Identifier: AGPL-3.0-only
// SPDX-FileCopyrightText: 2026 ExtraTunnel (Someet Shende, Shivansh Dwivedi)
// The page side of ExtraTunnel: stop each send, have the gateway seal the text, put the sealed
// text in the box, and only then let the site send it. If any step fails, nothing is sent.
(() => {
  const ET = (globalThis.__et ||= {});
  const H = ET.h, E = ET.editor, UI = ET.ui, site = ET.site;
  const REASONS = globalThis.ET_SHARED.REASONS;
  const CANCEL_RE = /cancel|discard|close|dismiss|back/i;
  const sleep = E.sleep;

  let state = { ready: false, enabled: true, connected: false, reason: 'starting', local: true, theme: 'dark' };
  let port = null, gone = false;
  let busy = false;
  let approved = null;                 // { norm, until }: the sealed text we just put in the box
  let swallowEnter = false;
  let lastLinkClick = 0;
  let warnedSetup = false;

  // ------------------------------------------------------------------ talking to the background worker
  ET.send = async (msg) => {
    try { return await chrome.runtime.sendMessage(msg); } catch { gone = true; return { ok: false, kind: 'gone' }; }
  };
  function connect() {
    try { port = chrome.runtime.connect({ name: 'et-tab' }); } catch { gone = true; port = null; return; }
    port.onMessage.addListener((m) => { if (m && m.type === 'state') apply(m.state); });
    port.onDisconnect.addListener(() => { port = null; setTimeout(connect, 800); });
  }
  setInterval(() => { try { port && port.postMessage({ type: 'ping' }); } catch { /* worker restarting */ } }, 20000);

  /** True unless we know for certain that the switch is off, or that this is a person's own install that is not
   *  set up yet (it warns instead). Not knowing counts as on. */
  const guarding = () => !(state.ready && (!state.enabled || state.setup));

  function apply(next) {
    const was = state;
    state = next;
    UI.setTheme(state.theme);
    document.documentElement.setAttribute('data-et-guard', guarding() ? 'on' : 'off');
    if (site.builtin && state.ready && !state.enabled) UI.block(true, turnOn);
    else UI.block(false);
    if (state.connected && !was.connected) ET.restore.retry();
    updateBar();
  }
  async function turnOn() {
    UI.busyBlock();
    const r = await ET.send({ type: 'enabled:set', enabled: true });
    if (!r || !r.ok) UI.block(true, turnOn);
  }

  // ------------------------------------------------------------------ which chat is this
  // The gateway keeps one mapping per chat. A new chat has no id in its address until after the
  // first message, so it starts under a temporary name; when the id shows up, we record that the
  // id means that name, and the mapping carries over (also after a reload).
  const aliasMem = new Map(), guidedMem = new Set();
  let cur = null, lastHref = null, readyP = Promise.resolve(), firstSendAt = 0;
  const tab = { messages: 0, details: new Set() };
  let chat = newChat();
  function newChat() { return { messages: 0, items: [], total: new Set(), receipt: null, guide: false, failAt: 0, failKind: null }; }
  const freshName = () => 'new-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);

  function openChat(id) {
    firstSendAt = 0;
    const mine = cur = { urlId: id, key: id == null ? freshName() : (aliasMem.get(id) || id) };
    chat = newChat();
    if (id != null && !aliasMem.has(id)) {
      readyP = ET.send({ type: 'conv:resolve', id }).then((r) => {
        if (!r || !r.ok || cur !== mine) return;
        aliasMem.set(id, r.conversation);
        if (r.guided) guidedMem.add(r.conversation);
        if (r.conversation !== mine.key) { mine.key = r.conversation; ET.restore.rekey(); }
      });
    } else {
      readyP = Promise.resolve();
    }
  }
  function syncChat() {
    if (location.href === lastHref) return;
    const first = lastHref === null;
    lastHref = location.href;
    const id = site.conversationId();
    if (cur && id === cur.urlId) return;
    const carried = cur && cur.urlId == null && id != null && firstSendAt && Date.now() - firstSendAt < 180000 &&
      Date.now() - lastLinkClick > 1500 && !aliasMem.has(id);
    if (carried) {                                    // the new chat just got its id
      cur.urlId = id;
      aliasMem.set(id, cur.key);
      ET.send({ type: 'conv:alias', id, to: cur.key });
      return;
    }
    openChat(id);
    if (!first) { ET.restore.rekey(); updateBar(); }
  }
  ET.conv = {
    key() { syncChat(); return cur.key; },
    ready() { syncChat(); return readyP; },
  };
  setInterval(syncChat, 400);

  // ------------------------------------------------------------------ the status bar
  function updateBar() {
    if (document.readyState === 'loading') return;      // wait until the page has built itself
    if (state.ready && !state.enabled) { UI.hideBar(); return; }
    const where = state.local ? 'on this device' : 'inside your company';
    const flags = ET.restore.flags();
    const n = chat.items.length;
    if (gone) UI.bar('warn', 'ExtraTunnel was updated. Reload this page.');
    else if (!state.ready) UI.bar('idle', 'ExtraTunnel is starting');
    else if (state.setup) UI.bar('warn', 'Not set up. Messages are sent as typed.');
    else if (!state.connected) UI.bar('warn', 'Not connected. Nothing can be sent.');
    else if (busy) UI.bar('busy', 'Protecting your message…');
    else if (Date.now() - chat.failAt < 8000) UI.bar('warn', 'Nothing was sent');
    else if (flags) UI.bar('warn', flags === 1 ? 'Check the reply: 1 placeholder not recognised' : 'Check the reply: ' + flags + ' placeholders not recognised');
    else if (site.degraded) UI.bar('warn', 'This page looks different. Check before you send.');
    else if (!chat.messages) UI.bar('ok', 'On. Private details stay ' + where);
    else if (!n) UI.bar('ok', 'No private details in the last message');
    else UI.bar('ok', (n === 1 ? 'detail stays ' : 'details stay ') + where, n);
    UI.details(state.ready && state.connected && (chat.messages || flags)
      ? { items: chat.items, receipt: chat.receipt, total: chat.total.size, flags, where, guide: chat.guide } : null);
    placeBar();
  }
  function placeBar() {
    const box = site.composer();
    UI.place(box ? site.box(box).getBoundingClientRect() : null);
  }
  setInterval(placeBar, 400);
  addEventListener('resize', placeBar, { passive: true });
  addEventListener('scroll', placeBar, { passive: true, capture: true });
  ET.restore.onChange = updateBar;

  // ------------------------------------------------------------------ nothing was sent
  function fail(kind, r) {
    const text = {
      blocked: REASONS.blocked + (r && r.receipt ? ' Receipt ' + r.receipt + '.' : '') + ' Reword the message, or ask your admin.',
      changed: 'The message changed while it was being protected. Press send again.',
      editor: 'ExtraTunnel could not put the protected text into the message box. The page may have changed. Your message is still in the box.',
      files: 'This message has a file or image attached, and files are not protected yet. Remove it and send again.',
      gone: 'ExtraTunnel was updated or restarted. Reload this page and try again.',
    }[kind] || REASONS[kind] || REASONS.error;
    chat.failAt = Date.now();
    chat.failKind = kind;
    UI.banner('Nothing was sent.', text, { id: 'send' });
    setTimeout(updateBar, 8100);
  }
  function fileBanner() {
    UI.banner('The file was not attached.', 'Files and images are not protected yet. Paste the text into the message box instead.',
      { id: 'file', timeout: 10000 });
  }

  // ------------------------------------------------------------------ seal, replace, send
  const isApproved = (el) => !!approved && Date.now() < approved.until && H.norm(E.read(el)) === approved.norm;
  const stop = (e) => { e.preventDefault(); e.stopImmediatePropagation(); };

  /** Decide, at the moment of the click or key press, whether this send may go. Returns true when stopped. */
  function intercept(el, trigger, event) {
    if (state.ready && !state.enabled) {              // switch off: covered sites are blocked, other sites are left alone
      if (site.builtin) stop(event);
      return site.builtin;
    }
    if (state.ready && state.setup) {                 // a person's own install, not set up yet: warn once, do not stop
      if (!warnedSetup) { warnedSetup = true; UI.banner('Not protected yet.', REASONS.setupOpen, { id: 'setup', timeout: 10000 }); }
      return false;
    }
    const text = E.read(el);
    if (isApproved(el)) return false;                 // the sealed text we placed a moment ago, on its way out
    const files = site.attachments(el);
    if (!text.trim() && !files.length) return false;  // an empty box: nothing to protect
    stop(event);
    if (busy) return true;
    busy = true;
    updateBar();
    sealAndSend(el, text, trigger, files)
      .catch(() => fail('error'))
      .finally(() => { busy = false; updateBar(); });
    return true;
  }

  async function sealAndSend(el, text, trigger, files) {
    UI.clearBanners('send');
    if (gone) return fail('gone');
    if (!state.ready) return fail('starting');
    if (files.length) return fail('files');
    await ET.conv.ready();
    const conv = ET.conv.key();

    // Text that already holds placeholders (an edited or re-sent message) is first turned back
    // into real values, so the gateway seals it afresh under the same placeholders.
    let { text: clean, hadGuide } = H.stripGuide(text);
    if (clean.includes(H.OPEN)) {
      const back = await ET.send({ type: 'unseal:text', conversation: conv, text: clean });
      if (!back || !back.ok) return fail(back ? back.kind : 'error', back);
      clean = back.text;
    }
    const needGuide = hadGuide || !guidedMem.has(conv);
    const r = await ET.send({ type: 'seal', conversation: conv, text: clean, guide: needGuide });
    if (!r || !r.ok) return fail(r ? r.kind : 'error', r);
    if (needGuide && !r.guide) return fail('error');
    const out = needGuide ? H.wrapGuide(r.guide, r.text) : r.text;

    if (!el.isConnected || E.read(el) !== text) return fail('changed');
    ET.restore.seed(conv, r.items);
    if (!(await E.write(el, out, site.adapter.writeOrder))) return fail('editor');
    if (site.attachments(el).length) return fail('files');           // e.g. a site that turned the text into a file

    const mark = approved = { norm: H.norm(out), until: Date.now() + 6000 };
    chat.items = r.items;
    chat.receipt = r.receipt;
    chat.guide = needGuide;
    chat.messages++;
    tab.messages++;
    for (const item of r.items) { chat.total.add(item.handle); tab.details.add(conv + ':' + item.handle); }
    if (cur.urlId == null) firstSendAt = Date.now();
    await release(el, trigger);

    let sent = false;
    for (let i = 0; i < 40 && !sent; i++) {
      await sleep(100);
      sent = !el.isConnected || H.norm(E.read(el)) !== mark.norm;
    }
    if (approved === mark) approved = null;
    if (sent) {
      if (needGuide) { guidedMem.add(conv); ET.send({ type: 'conv:guided', conversation: conv }); }
    } else {
      chat.messages--; tab.messages--;
      UI.banner('Your message is protected and ready.', 'The page did not send it by itself. Press send once more.',
        { id: 'send', tone: 'info', timeout: 15000 });
    }
  }

  /** Let the site send what is now in the box: its own send button if there is one, else Enter. */
  async function release(el, trigger) {
    if (trigger.type === 'submit' && trigger.form.isConnected) {
      const by = trigger.submitter && trigger.submitter.isConnected ? trigger.submitter : undefined;
      trigger.form.requestSubmit(by);
      return;
    }
    const main = el === site.composer();
    const usable = (b) => b && b.isConnected && E.visible(b) && !b.disabled && b.getAttribute('aria-disabled') !== 'true';
    let button = null;
    for (const until = Date.now() + 1500; Date.now() < until; await sleep(50)) {
      button = trigger.type === 'click' && usable(trigger.button) ? trigger.button : main ? site.sendFor(el) : null;
      if (usable(button) || (!main && trigger.type !== 'click')) break;
    }
    if (usable(button)) { button.click(); return; }
    for (const type of ['keydown', 'keypress', 'keyup']) {
      el.dispatchEvent(new KeyboardEvent(type, { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true, composed: true }));
    }
  }

  // ------------------------------------------------------------------ catching every way a message can leave
  const targetOf = (e) => (e.composedPath && e.composedPath()[0]) || e.target;
  const asElement = (n) => (n && n.nodeType === 1 ? n : n && n.parentElement);
  const label = (b) => (b.getAttribute('aria-label') || '') + ' ' + (b.textContent || '') + ' ' + (b.getAttribute('data-testid') || '');

  /** A text box with something in it, close to this button (an "edit message" box and its Save button). */
  function nearBox(button) {
    for (let a = button.parentElement, i = 0; a && i < 6; a = a.parentElement, i++) {
      for (const el of a.querySelectorAll(E.EDITABLE)) {
        if (E.visible(el) && !site.ours(el) && E.closest(el) === el && E.read(el).trim()) return el;
      }
    }
    return null;
  }

  // While the block screen is up, the page underneath gets no input at all.
  for (const type of ['keydown', 'keypress', 'keyup', 'beforeinput', 'input', 'paste', 'drop', 'mousedown', 'mouseup',
    'pointerdown', 'pointerup', 'click', 'dblclick', 'contextmenu', 'touchstart', 'submit']) {
    window.addEventListener(type, (e) => { if (UI.blocking() && !site.ours(e.target)) stop(e); }, true);
  }
  window.addEventListener('focusin', (e) => { if (UI.blocking() && !site.ours(e.target)) UI.keepFocus(); }, true);

  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.shiftKey || e.altKey || e.isComposing || e.keyCode === 229) return;
    const el = E.closest(asElement(targetOf(e)));
    if (!el || site.ours(el)) return;
    // The chat box, or any plain text box (an "edit message" box). Other rich editors, such as a
    // document canvas, use Enter for a new line and are left alone.
    if (el !== site.composer() && el.tagName !== 'TEXTAREA') return;
    swallowEnter = intercept(el, { type: 'enter' }, e);
  }, true);
  for (const type of ['keypress', 'keyup']) {
    window.addEventListener(type, (e) => {
      if (e.key !== 'Enter' || !swallowEnter || !e.isTrusted) return;
      stop(e);
      if (type === 'keyup') swallowEnter = false;
    }, true);
  }

  window.addEventListener('click', (e) => {
    const t = asElement(targetOf(e));
    if (!t || site.ours(e.target)) return;
    if (t.closest('a[href], nav, aside, [role="navigation"]')) lastLinkClick = Date.now();
    if (t.matches('input[type="file"]')) {                         // a file picker about to open
      if (guarding()) { stop(e); fileBanner(); }
      return;
    }
    const button = t.closest('button, [role="button"], input[type="submit"], input[type="button"]');
    if (!button) return;
    const composer = site.composer();
    let el = null;
    if (site.isSend(button)) el = nearBox(button) || composer;
    else {
      const near = nearBox(button);
      const covered = near && (near.tagName === 'TEXTAREA' || site.degraded) && (near !== composer || site.degraded);
      if (covered && !CANCEL_RE.test(label(button))) el = near;
    }
    if (el) intercept(el, { type: 'click', button }, e);
  }, true);

  window.addEventListener('submit', (e) => {
    const form = e.target;
    if (!(form instanceof HTMLFormElement) || site.ours(form)) return;
    const composer = site.composer();
    const el = [...form.querySelectorAll(E.EDITABLE)].find((x) =>
      E.visible(x) && E.closest(x) === x && (x === composer || x.tagName === 'TEXTAREA') && E.read(x).trim());
    if (el) intercept(el, { type: 'submit', form, submitter: e.submitter }, e);
  }, true);

  // ------------------------------------------------------------------ files and images
  // Sites upload a file the moment it is attached, before send is pressed. So attaching is
  // stopped at the door: the picker, drag and drop, and pasted files.
  window.addEventListener('change', (e) => {
    const t = asElement(targetOf(e));
    if (!t || !t.matches || !t.matches('input[type="file"]') || !t.files || !t.files.length || !guarding()) return;
    t.value = '';
    stop(e);
    fileBanner();
  }, true);
  window.addEventListener('drop', (e) => {
    if (!guarding() || !e.dataTransfer || ![...e.dataTransfer.types].includes('Files') || site.ours(e.target)) return;
    stop(e);
    fileBanner();
  }, true);
  window.addEventListener('paste', (e) => {
    const data = e.clipboardData;
    if (!guarding() || !data || ![...data.items].some((i) => i.kind === 'file') || site.ours(e.target)) return;
    stop(e);
    const text = data.getData('text/plain');
    const el = E.closest(asElement(targetOf(e)));
    if (text && el) E.insertAtCaret(el, text);                      // keep the words, leave the picture behind
    else fileBanner();
  }, true);
  document.addEventListener('et:file-blocked', fileBanner);

  // The site's own Copy buttons copy the raw reply. page/hook.js asks us for the real values.
  document.addEventListener('et:copy-request', async (e) => {
    let req;
    try { req = JSON.parse(e.detail); } catch { return; }
    let text = req.text;
    if (state.ready && state.enabled) {
      try { text = await ET.restore.unsealText(String(req.text), !!req.html); } catch { /* leave as it was */ }
    }
    document.dispatchEvent(new CustomEvent('et:copy-reply', { detail: JSON.stringify({ id: req.id, text }) }));
  });

  // ------------------------------------------------------------------ the popup asks about this tab
  chrome.runtime.onMessage.addListener((msg, sender, reply) => {
    if (sender.id !== chrome.runtime.id || !msg) return false;
    if (msg.type === 'tab:view') { ET.restore.setAiView(!!msg.ai); reply({ ok: true }); return false; }
    if (msg.type === 'tab:state') {
      reply({
        ok: true, site: site.adapter.label, builtin: site.builtin, origin: location.origin, messages: tab.messages,
        details: tab.details.size, last: chat.items.length, receipt: chat.receipt, aiView: ET.restore.aiView(),
        flags: ET.restore.flags(), degraded: site.degraded, wrote: E.lastWay || null,
        stopped: Date.now() - chat.failAt < 60000 ? chat.failKind : null,
      });
      return false;
    }
    return false;
  });

  document.documentElement.setAttribute('data-et-guard', 'on');
  syncChat();
  connect();
  ET.restore.start();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => { ET.restore.scan(); updateBar(); });
  else updateBar();
})();
