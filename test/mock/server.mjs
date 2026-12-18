// SPDX-License-Identifier: AGPL-3.0-only
// SPDX-FileCopyrightText: 2026 ExtraTunnel (Someet Shende, Shivansh Dwivedi)
// Local stand-ins for the three AI sites (and one plain chat site), for testing without an account.
// Each page reproduces the parts of the real site ExtraTunnel touches: the rich-text chat box, the
// send button, Enter to send, a reply that streams in and repeats placeholders and a compute tag,
// the address changing after the first message, an attach button and a Copy button.
//
//   node test/mock/server.mjs            http://127.0.0.1:8830/
//
// The "AI" here is a few lines of code: it answers with the placeholders it was sent. Everything
// the pages send is kept in memory (GET /__log) so tests can check what would have left.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { randomUUID, randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join, normalize, extname } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const modules = join(here, '..', '..', 'node_modules');
const SITES = ['chatgpt', 'claude', 'gemini', 'generic'];
const TYPES = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.map': 'application/json' };
const OPEN = '⟦', CLOSE = '⟧';

/** What a model that follows the language guide would write back. */
export function makeReply(history, text) {
  const cut = text.indexOf('[End of privacy guide');
  const body = cut >= 0 ? text.slice(text.indexOf(']', cut) + 1) : text;
  const seen = {};
  for (const msg of [...history, { text: body }]) {
    const own = msg.text.indexOf('[End of privacy guide');
    const part = own >= 0 ? msg.text.slice(own) : msg.text;
    for (const m of part.matchAll(/⟦([A-Z]+)_(\d+)⟧/g)) (seen[m[1]] ||= new Set()).add(`${m[1]}_${m[2]}`);
  }
  const first = (type, n = 0) => [...(seen[type] || [])][n];
  const h = (name) => OPEN + name + CLOSE;
  let out;
  const draft = body.includes(OPEN + 'AMT_') && body.includes(OPEN + 'NAME_');     // this message itself has a name and an amount
  if (!draft && /\bemail\b/i.test(body) && first('EMAIL')) {
    out = `The email on file is ${h(first('EMAIL'))}.`;
    if (first('ID')) out += ` The account ends in ${OPEN}= last4(${first('ID')})${CLOSE}.`;
  } else if (first('NAME') && first('AMT')) {
    const name = [first('NAME'), first('NAME', 1)].filter(Boolean).map(h).join(' ');
    const amt = first('AMT');
    out = `Here is a draft.\n\nDear ${name}, this is a reminder that **${h(amt)}** is due` +
      (first('DATE') ? ` on ${h(first('DATE'))}` : '') + '.\n\n' +
      `A 2% late fee would come to ${OPEN}= ${amt} * 2 / 100${CLOSE}, and double the amount is ${OPEN}= ${amt}*2 + ${amt}*0${CLOSE}. ` +
      `Please quote ${first('NAME')} with the payment.\n\n- Amount: ${h(amt)}` + (first('EMAIL') ? `\n- Contact: ${h(first('EMAIL'))}` : '');
  } else if (Object.keys(seen).length) {
    out = 'Noted: ' + Object.values(seen).flatMap((s) => [...s]).slice(0, 6).map(h).join(', ') + '.';
  } else {
    out = 'Nothing private was in that message.';
  }
  if (/\bunknown\b/i.test(body)) out += `\n\nAlso copy ${h('NAME_99')} on it.`;
  if (/\bbroken\b/i.test(body)) out += ` Reference ${OPEN}AMT_`;
  return out;
}

export function startMock(port = 8830) {
  const log = [];                       // everything a page sent to its "server"
  const convs = new Map();              // id -> [{ role, text }]

  async function page(site, root, res) {
    const nonce = randomBytes(12).toString('base64');
    let html = await readFile(join(here, 'sites', site + '.html'), 'utf8');
    html = html.replaceAll('__ROOT__', root).replaceAll('__NONCE__', nonce);
    // A strict policy, like the real sites: no inline styles or scripts without the nonce, and the
    // page may only talk to its own address. ExtraTunnel has to work inside this.
    let csp = `default-src 'self'; script-src 'self' 'nonce-${nonce}'; style-src 'self' 'nonce-${nonce}'; ` +
      `connect-src 'self'; img-src 'self' data:; base-uri 'none'; object-src 'none'`;
    if (site === 'gemini') csp += `; require-trusted-types-for 'script'; trusted-types default`;
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': csp, 'cache-control': 'no-store' });
    res.end(html);
  }
  async function file(path, res) {
    try {
      const data = await readFile(path);
      res.writeHead(200, { 'content-type': (TYPES[extname(path)] || 'application/octet-stream') + '; charset=utf-8', 'cache-control': 'no-store' });
      res.end(data);
    } catch { res.writeHead(404).end('not found'); }
  }
  const json = (res, body, status = 200) => {
    res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify(body));
  };
  const read = (req) => new Promise((resolve) => { let s = ''; req.on('data', (c) => { s += c; }); req.on('end', () => resolve(s)); });

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x');
    const parts = url.pathname.split('/').filter(Boolean);
    try {
      if (url.pathname === '/__log') return json(res, { log });
      if (url.pathname === '/__reset') { log.length = 0; convs.clear(); return json(res, { ok: true }); }
      if (!parts.length) {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        return res.end('<!doctype html><title>Mock AI sites</title><h1>Mock AI sites</h1><ul>' +
          SITES.map((s) => `<li><a href="/${s}/">${s}</a></li>`).join('') + '</ul>');
      }
      const site = parts[0];
      if (!SITES.includes(site)) return res.writeHead(404).end('not found');
      // Tests open the pages under the real host names; then the page lives at "/" and not "/chatgpt".
      const root = req.headers['x-mock-root'] === 'none' ? '' : '/' + site;
      const rest = parts.slice(1);
      if (rest[0] === '__mock') return file(join(here, 'assets', normalize(rest.slice(1).join('/')).replace(/^(\.\.[/\\])+/, '')), res);
      if (rest[0] === '__nm') return file(join(modules, normalize(rest.slice(1).join('/')).replace(/^(\.\.[/\\])+/, '')), res);
      if (rest[0] === '__api') {
        if (rest[1] === 'send' && req.method === 'POST') {
          const body = JSON.parse(await read(req));
          const id = body.conversation || (site === 'gemini' ? randomBytes(8).toString('hex') : randomUUID());
          const history = convs.get(id) || [];
          const text = String(body.text);
          const reply = makeReply(history, text);
          log.push({ site, kind: 'message', conversation: id, text, at: Date.now() });
          convs.set(id, [...history, { role: 'user', text }, { role: 'assistant', text: reply }]);
          return json(res, { conversation: id, reply });
        }
        if (rest[1] === 'upload' && req.method === 'POST') {
          log.push({ site, kind: 'upload', text: await read(req), at: Date.now() });
          return json(res, { ok: true });
        }
        if (rest[1] === 'conversation') return json(res, { messages: convs.get(rest[2]) || [] });
        return json(res, { error: 'unknown' }, 404);
      }
      return page(site, root, res);
    } catch (err) {
      json(res, { error: String(err) }, 500);
    }
  });
  return new Promise((resolve) => {
    server.listen(port, '127.0.0.1', () => resolve({
      port, url: `http://127.0.0.1:${port}`, log, convs,
      reset() { log.length = 0; convs.clear(); },
      close: () => new Promise((done) => server.close(done)),
    }));
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.MOCK_PORT || 8830);
  startMock(port).then((m) => console.log('Mock AI sites: ' + m.url + '/  (chatgpt, claude, gemini, generic)'));
}
