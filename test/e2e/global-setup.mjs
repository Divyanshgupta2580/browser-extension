// SPDX-License-Identifier: AGPL-3.0-only
// SPDX-FileCopyrightText: 2026 ExtraTunnel (Someet Shende, Shivansh Dwivedi)
// Starts what the tests need, all on this machine:
//   - a real ExtraTunnel gateway with its own empty data folder (from ../app), set to the "Business details" level
//     so names, amounts, dates and emails are swapped (a new install starts at "Essentials")
//   - the mock AI sites
//   - a tiny stand-in gateway that always refuses (HTTP 422), for the one case the real gateway
//     will not produce on demand, and that counts status calls (the heartbeat)
import { spawn } from 'node:child_process';
import http from 'node:http';
import { existsSync } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { startMock } from '../mock/server.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const GATEWAY_PORT = Number(process.env.ET_GATEWAY_PORT || 8822);
const MOCK_PORT = Number(process.env.ET_MOCK_PORT || 8830);
const STUB_PORT = Number(process.env.ET_STUB_PORT || 8831);

async function waitFor(url, ms = 30000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try { if ((await fetch(url)).ok) return; } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('Timed out waiting for ' + url);
}

function startStub(port) {
  const stats = { status: 0, seal: 0 };
  const server = http.createServer((req, res) => {
    const send = (code, body) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };
    if (req.url === '/__stats') return send(200, stats);
    if (!/^Bearer et_/.test(req.headers.authorization || '')) return send(401, { error: 'A valid ExtraTunnel token is required.' });
    if (req.url === '/api/x/status') { stats.status++; return send(200, { ok: true, version: 'stub', user: 'Stub', mode: 'strict', key_id: 'stub' }); }
    if (req.url === '/api/x/seal') { stats.seal++; return send(422, { error: 'Nothing was sent. 1 item(s) did not pass the outbound check.', receipt: 'r_stub422' }); }
    return send(200, { text: '', restored: 0, computed: 0, unknown: [] });
  });
  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve(server)));
}

export default async function globalSetup() {
  const tmp = join(root, '.tmp');
  const home = join(tmp, 'gateway-home');
  await rm(home, { recursive: true, force: true });
  await mkdir(home, { recursive: true });

  const gateway = `http://127.0.0.1:${GATEWAY_PORT}`;
  if (await fetch(gateway + '/healthz').then((r) => r.ok, () => false)) {
    throw new Error(`Something is already listening on port ${GATEWAY_PORT} (a gateway left over from an earlier run?). ` +
      'Stop it, or set ET_GATEWAY_PORT to another port.');
  }
  // The gateway comes from the desktop repository (its app/ folder): ET_APP_DIR, else ../desktop/app, else ../app.
  const app = process.env.ET_APP_DIR || [join(root, '..', 'desktop', 'app'), join(root, '..', 'app')].find((d) => existsSync(d)) ||
    join(root, '..', 'desktop', 'app');
  const python = process.env.ET_PYTHON || join(app, '.venv', 'bin', 'python');
  if (!existsSync(python)) throw new Error(`No gateway Python at ${python}. Clone github.com/extratunnel/desktop beside this ` +
    'folder and run `uv sync` in desktop/app, or set ET_APP_DIR / ET_PYTHON (see CONTRIBUTING.md).');
  const gw = spawn(python, ['-m', 'extratunnel', 'serve', '--port', String(GATEWAY_PORT)], {
    cwd: app, env: { ...process.env, EXTRATUNNEL_HOME: home, EXTRATUNNEL_PROTECTION: 'business' }, stdio: 'ignore' });
  process.on('exit', () => { try { gw.kill('SIGTERM'); } catch { /* already gone */ } });
  await waitFor(gateway + '/healthz');

  // An account and a token, the way a person would get them in the app.
  const signup = await fetch(gateway + '/api/auth/signup', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: 'tester@example.com', name: 'Test Person', password: 'correct-horse-battery' }) });
  if (!signup.ok) throw new Error('signup failed: ' + signup.status + ' ' + await signup.text());
  const cookie = signup.headers.get('set-cookie').split(';')[0];
  const made = await fetch(gateway + '/api/tokens', {
    method: 'POST', headers: { 'content-type': 'application/json', cookie, 'X-ET': '1' },
    body: JSON.stringify({ name: 'Browser extension (tests)', profile: 'chat' }) });
  const token = (await made.json()).token;
  if (!token || !token.startsWith('et_')) throw new Error('no token from the gateway');

  const mock = await startMock(MOCK_PORT);
  const stub = await startStub(STUB_PORT);
  await writeFile(join(tmp, 'env.json'), JSON.stringify({
    gateway, token, mock: mock.url, stub: `http://127.0.0.1:${STUB_PORT}`, dead: 'http://127.0.0.1:9' }));

  return async () => {
    gw.kill('SIGTERM');
    await mock.close();
    await new Promise((r) => stub.close(r));
  };
}
