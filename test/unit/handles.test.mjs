// SPDX-License-Identifier: AGPL-3.0-only
// SPDX-FileCopyrightText: 2026 ExtraTunnel (Someet Shende, Shivansh Dwivedi)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const H = require('../../content/handles.js');
const O = H.OPEN, C = H.CLOSE;
const kinds = (text, opts) => H.parse(text, opts).map((s) => s.t + ':' + text.slice(s.s, s.e));

test('finds handles and compute tags', () => {
  assert.deepEqual(kinds(`Dear ${O}NAME_1${C}, fee ${O}= AMT_1 * 2 / 100${C}.`),
    [`handle:${O}NAME_1${C}`, `tag:${O}= AMT_1 * 2 / 100${C}`]);
});

test('a bracket that is not closed yet runs to the end and is its own kind', () => {
  for (const partial of [`${O}`, `${O}N`, `${O}NAME_`, `${O}NAME_1`, `${O}= AMT_1 * `]) {
    const segs = H.parse('Dear ' + partial);
    assert.equal(segs.length, 1);
    assert.equal(segs[0].t, 'open');
    assert.equal(segs[0].s, 5);
    assert.equal(segs[0].e, 5 + partial.length);
  }
});

test('nested brackets inside a tag stay one tag', () => {
  const text = `${O}= ${O}AMT_1${C} + ${O}AMT_2${C}${C} end`;
  const segs = H.parse(text);
  assert.equal(segs.length, 1);
  assert.equal(segs[0].t, 'tag');
  assert.equal(text.slice(segs[0].e), ' end');
});

test('curly quotes and hard spaces in a tag are tidied before it is looked up', () => {
  const [seg] = H.parse(`${O}= “within” if AMT_1 <= AMT_2 else ‘over’${C}`);
  assert.equal(seg.key, `${O}= "within" if AMT_1 <= AMT_2 else 'over'${C}`);
});

test('handles written without brackets are found only when asked, and not at the very end while text may still arrive', () => {
  assert.deepEqual(kinds('quote NAME_1 please'), []);
  assert.deepEqual(kinds('quote NAME_1 please', { bare: true }), ['bare:NAME_1']);
  assert.deepEqual(kinds('quote NAME_1', { bare: true, holdTail: true }), []);
  assert.deepEqual(kinds('quote NAME_1', { bare: true }), ['bare:NAME_1']);
  assert.deepEqual(kinds('xNAME_1 NAME_1x MY_NAME_1 name_1', { bare: true }), []);
});

test('the guide block is one unit, so its example handles are never looked up', () => {
  const guide = `Use handles such as ${O}NAME_1${C} and ${O}= AMT_1 + AMT_2${C}.`;
  const sent = H.wrapGuide(guide, `Hello ${O}NAME_3${C}`);
  assert.deepEqual(H.parse(sent).map((s) => s.t), ['guide', 'handle']);
  assert.deepEqual(H.tokensIn(sent), [`${O}NAME_3${C}`]);
  const back = H.stripGuide(sent);
  assert.equal(back.hadGuide, true);
  assert.equal(back.text, `Hello ${O}NAME_3${C}`);
  assert.deepEqual(H.stripGuide('no guide here'), { text: 'no guide here', hadGuide: false });
});

test('a guide whose end is not in this piece of text hides the rest of the piece', () => {
  const text = H.GUIDE_START + `\nrules ${O}NAME_1${C}`;
  const segs = H.parse(text);
  assert.equal(segs.length, 1);
  assert.equal(segs[0].t, 'guide');
  assert.equal(segs[0].e, text.length);
});

test('replaceAll swaps what is known and leaves the rest as written', () => {
  const known = { [`${O}NAME_1${C}`]: 'Priyanka', [`${O}= AMT_1 * 2${C}`]: '$10' };
  const out = H.replaceAll(`${O}NAME_1${C} owes ${O}= AMT_1 * 2${C} to ${O}NAME_9${C}`, (k) => known[k]);
  assert.equal(out, `Priyanka owes $10 to ${O}NAME_9${C}`);
});

test('norm ignores the white space an editor may change', () => {
  assert.equal(H.norm('a\n\n b c​ '), H.norm('a b c'));
  assert.notEqual(H.norm('a b c'), H.norm('a b d'));
});
