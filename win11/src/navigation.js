'use strict';

const SITE_DOMAIN = 'yehangshe.com';
const LOGIN_DOMAIN = 'discord.com';
const ERR_ABORTED = -3;

function hostMatches(host, domain) {
  return host === domain || host.endsWith(`.${domain}`);
}

function classifyUrl(raw) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    return 'blocked';
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return 'blocked';
  if (url.protocol === 'https:') {
    if (hostMatches(url.hostname, SITE_DOMAIN)) return 'site';
    if (hostMatches(url.hostname, LOGIN_DOMAIN)) return 'login';
  }
  return 'external';
}

function isMainFrameLoadFailure(errorCode, isMainFrame) {
  return isMainFrame && errorCode !== ERR_ABORTED;
}

module.exports = { classifyUrl, isMainFrameLoadFailure };
