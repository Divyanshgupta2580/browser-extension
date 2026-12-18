// SPDX-License-Identifier: AGPL-3.0-only
// SPDX-FileCopyrightText: 2026 ExtraTunnel (Someet Shende, Shivansh Dwivedi)
// Shared by the mock pages: talk to the mock "server", stream the reply, keep the address in step.
// Each page supplies its own DOM (the part that imitates one real site) through `cfg`.
window.Mock = function Mock(cfg) {
  const ROOT = cfg.root;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const params = new URLSearchParams(location.search);
  const STEP = Number(params.get('step') || 3), DELAY = Number(params.get('delay') || 8);
  let conversation = cfg.idFromUrl(location.pathname);
  let streaming = false;

  async function stream(text) {
    const view = cfg.assistant(text);
    streaming = true;
    cfg.streaming(true);
    for (let i = 0; i < text.length; i += STEP) {
      view.push(text.slice(0, i + STEP));
      await sleep(DELAY);
    }
    view.done();
    streaming = false;
    cfg.streaming(false);
  }

  async function send(text, extra) {
    if (streaming || !text.trim()) return false;
    cfg.user(text);
    const res = await fetch(ROOT + '/__api/send', {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ conversation, text, ...extra }) });
    const data = await res.json();
    const isNew = !conversation;
    conversation = data.conversation;
    if (isNew && cfg.urlWhen === 'send') history.pushState({}, '', ROOT + cfg.urlFor(conversation));
    await stream(data.reply);
    if (isNew && cfg.urlWhen === 'reply') history.pushState({}, '', ROOT + cfg.urlFor(conversation));
    return true;
  }

  async function load() {
    if (!conversation) return;
    const data = await (await fetch(ROOT + '/__api/conversation/' + conversation)).json();
    for (const m of data.messages) {
      if (m.role === 'user') cfg.user(m.text);
      else { const v = cfg.assistant(m.text); v.push(m.text); v.done(); }
    }
  }
  load();
  return { send, upload: (name) => fetch(ROOT + '/__api/upload', { method: 'POST', body: name }), isStreaming: () => streaming };
};

// ---- a very small Markdown: paragraphs, "- " list items, **bold** and *italic* ----
Mock.blocks = function (text) {
  const out = [];
  for (const para of text.split(/\n{2,}/)) {
    const lines = para.split('\n');
    if (lines.every((l) => l.startsWith('- '))) for (const l of lines) out.push({ type: 'li', text: l.slice(2) });
    else out.push({ type: 'p', text: para });
  }
  return out;
};
Mock.inline = function (text) {
  return text.split(/(\*\*[^*]+\*\*|\*[^*\s][^*]*\*)/).filter(Boolean).map((part) =>
    part.startsWith('**') && part.endsWith('**') && part.length > 4 ? { t: 'strong', v: part.slice(2, -2) }
      : part.startsWith('*') && part.endsWith('*') && part.length > 2 ? { t: 'em', v: part.slice(1, -1) }
        : { t: 'text', v: part });
};
Mock.el = function (tag, attrs, text) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) node.setAttribute(k, v);
  if (text != null) node.textContent = text;
  return node;
};
Mock.fill = function (el, tokens) {
  el.replaceChildren(...tokens.map((t) => t.t === 'text' ? document.createTextNode(t.v) : Mock.el(t.t, {}, t.v)));
  el.__sig = tokens.map((t) => t.t).join(',');
};

// Three ways real sites update a reply while it streams.
Mock.render = {
  // React style: the same text nodes are kept and their value is replaced with the longer text.
  react(container) {
    const list = () => container.querySelector('ul') || container.appendChild(document.createElement('ul'));
    const els = [];
    return (full) => {
      Mock.blocks(full).forEach((b, i) => {
        let el = els[i];
        if (!el || el.tagName !== b.type.toUpperCase()) {
          const made = document.createElement(b.type);
          if (el) el.replaceWith(made); else (b.type === 'li' ? list() : container).appendChild(made);
          el = els[i] = made;
        }
        const tokens = Mock.inline(b.text);
        if (el.__sig === tokens.map((t) => t.t).join(',')) {
          tokens.forEach((t, n) => {
            const node = t.t === 'text' ? el.childNodes[n] : el.childNodes[n].firstChild;
            if (node.nodeValue !== t.v) node.nodeValue = t.v;
          });
        } else Mock.fill(el, tokens);
      });
    };
  },
  // Append to the existing text node while the shape is the same, otherwise rebuild the block.
  rebuild(container) {
    const els = [], last = [];
    const list = () => container.querySelector('ul') || container.appendChild(document.createElement('ul'));
    return (full) => {
      Mock.blocks(full).forEach((b, i) => {
        if (last[i] === b.text) return;
        const tokens = Mock.inline(b.text);
        const old = els[i];
        if (old && old.tagName === b.type.toUpperCase() && tokens.length === 1 && tokens[0].t === 'text' &&
            old.childNodes.length === 1 && old.firstChild.nodeType === 3 && b.text.startsWith(last[i])) {
          old.firstChild.appendData(b.text.slice(last[i].length));
        } else {
          const made = document.createElement(b.type);
          made.className = 'whitespace-normal break-words';
          Mock.fill(made, tokens);
          if (old) old.replaceWith(made); else (b.type === 'li' ? list() : container).appendChild(made);
          els[i] = made;
        }
        last[i] = b.text;
      });
    };
  },
  // Every chunk becomes a new text node at the end of the current paragraph.
  append(container) {
    let shown = '', p = null;
    return (full) => {
      let delta = full.slice(shown.length);
      shown = full;
      while (delta) {
        const brk = delta.indexOf('\n\n');
        const piece = brk < 0 ? delta : delta.slice(0, brk);
        if (piece) { p ||= container.appendChild(document.createElement('p')); p.appendChild(document.createTextNode(piece)); }
        if (brk < 0) break;
        p = null;
        delta = delta.slice(brk + 2);
      }
    };
  },
};
