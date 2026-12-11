'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { classifyUrl, isMainFrameLoadFailure } = require('../src/navigation');

test('site urls stay in the pane', () => {
  assert.equal(classifyUrl('https://yehangshe.com/app/dealer-heatmap'), 'site');
  assert.equal(classifyUrl('https://docs.yehangshe.com/x'), 'site');
  assert.equal(classifyUrl('https://YEHANGSHE.com/'), 'site');
});

test('discord urls are the login flow', () => {
  assert.equal(classifyUrl('https://discord.com/oauth2/authorize?x=1'), 'login');
  assert.equal(classifyUrl('https://www.discord.com/login'), 'login');
});

test('other web urls go to the default browser', () => {
  assert.equal(classifyUrl('https://example.com/'), 'external');
  assert.equal(classifyUrl('http://yehangshe.com/'), 'external');
  assert.equal(classifyUrl('http://discord.com/'), 'external');
});

test('lookalike hosts are not treated as the site or login', () => {
  assert.equal(classifyUrl('https://yehangshe.com.evil.com/'), 'external');
  assert.equal(classifyUrl('https://notyehangshe.com/'), 'external');
  assert.equal(classifyUrl('https://yehangshe.com@evil.com/'), 'external');
  assert.equal(classifyUrl('https://discord.com.evil.com/'), 'external');
});

test('non-web and malformed urls are blocked', () => {
  assert.equal(classifyUrl('javascript:alert(1)'), 'blocked');
  assert.equal(classifyUrl('file:///etc/passwd'), 'blocked');
  assert.equal(classifyUrl('mailto:a@b.c'), 'blocked');
  assert.equal(classifyUrl('not a url'), 'blocked');
  assert.equal(classifyUrl(''), 'blocked');
});

test('only a real main-frame failure counts as a load failure', () => {
  assert.equal(isMainFrameLoadFailure(-106, true), true);
  assert.equal(isMainFrameLoadFailure(-3, true), false);
  assert.equal(isMainFrameLoadFailure(-106, false), false);
});
