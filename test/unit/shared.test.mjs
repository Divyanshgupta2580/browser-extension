// SPDX-License-Identifier: AGPL-3.0-only
// SPDX-FileCopyrightText: 2026 ExtraTunnel (Someet Shende, Shivansh Dwivedi)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const S = createRequire(import.meta.url)('../../lib/shared.js');

test('gateway addresses are reduced to scheme, host and port', () => {
  assert.equal(S.normaliseGateway(''), 'http://127.0.0.1:8787');
  assert.equal(S.normaliseGateway('127.0.0.1:8822'), 'http://127.0.0.1:8822');
  assert.equal(S.normaliseGateway(' https://tunnel.example.com/app/#/connect '), 'https://tunnel.example.com');
  for (const bad of ['not a web address', 'ftp://example.com', 'http://user:pw@example.com', 'http://', 'javascript:alert(1)']) {
    assert.equal(S.normaliseGateway(bad), null, bad);
  }
});

test('a gateway that is not on this computer must use https', () => {
  assert.equal(S.normaliseGateway('tunnel.example.com'), 'https://tunnel.example.com');
  assert.equal(S.normaliseGateway('tunnel.example.com:8443/x'), 'https://tunnel.example.com:8443');
  assert.equal(S.normaliseGateway('localhost:9000'), 'http://localhost:9000');
  assert.equal(S.normaliseGateway('[::1]:8787'), 'http://[::1]:8787');
  assert.equal(S.normaliseGateway('http://tunnel.example.com'), null);
  assert.equal(S.normaliseGateway('http://10.0.0.5:8787'), null);
  assert.match(S.gatewayProblem('http://tunnel.example.com'), /https:\/\//);
  assert.equal(S.gatewayProblem('not a web address'), 'That is not a valid web address.');
  assert.equal(S.gatewayProblem('https://tunnel.example.com'), '');
  assert.equal(S.effectiveConfig({ gatewayUrl: 'http://tunnel.example.com' }, {}).gatewayInvalid, true);
});

test('a person\'s own install is unmanaged; any policy value makes it managed', () => {
  assert.equal(S.effectiveConfig({}, {}).managed.any, false);
  assert.equal(S.effectiveConfig({}, { lockOn: true }).managed.any, true);
  assert.equal(S.effectiveConfig({}, { token: 'et_company' }).managed.any, true);
  assert.ok(S.REASONS.setupOpen.length > 20);
});

test('a gateway on this computer is told apart from a company one', () => {
  assert.equal(S.isLocalGateway('http://127.0.0.1:8787'), true);
  assert.equal(S.isLocalGateway('http://localhost:9000'), true);
  assert.equal(S.isLocalGateway('https://tunnel.example.com'), false);
  assert.equal(S.originPattern('https://tunnel.example.com:8443'), 'https://tunnel.example.com/*');
});

test('on by default; off only when the person switched it off', () => {
  assert.equal(S.effectiveConfig({}, {}).enabled, true);
  assert.equal(S.effectiveConfig({ enabled: false }, {}).enabled, false);
  assert.equal(S.effectiveConfig(undefined, undefined).token, '');
});

test('company policy overrides local settings and lockOn keeps the switch on', () => {
  const c = S.effectiveConfig({ enabled: false, gatewayUrl: 'http://127.0.0.1:1', token: 'et_mine' },
    { lockOn: true, gatewayUrl: 'https://tunnel.example.com', token: 'et_company' });
  assert.deepEqual({ enabled: c.enabled, lockOn: c.lockOn, gatewayUrl: c.gatewayUrl, token: c.token, managed: c.managed },
    { enabled: true, lockOn: true, gatewayUrl: 'https://tunnel.example.com', token: 'et_company', managed: { gatewayUrl: true, token: true, any: true } });
  const partial = S.effectiveConfig({ token: 'et_mine' }, { gatewayUrl: 'https://tunnel.example.com' });
  assert.equal(partial.token, 'et_mine');
  assert.equal(partial.managed.token, false);
  assert.equal(partial.lockOn, false);
});

test('an address that cannot be used is flagged, not silently replaced', () => {
  const c = S.effectiveConfig({ gatewayUrl: 'not a web address' }, {});
  assert.equal(c.gatewayInvalid, true);
});

test('every reason has plain words', () => {
  for (const kind of ['setup', 'unreachable', 'auth', 'permission', 'address', 'blocked', 'timeout', 'error', 'off', 'starting']) {
    assert.ok(S.REASONS[kind] && S.REASONS[kind].length > 20, kind);
  }
});
