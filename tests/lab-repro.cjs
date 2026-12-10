#!/usr/bin/env node
'use strict';
/* Lab diagnostic reproduction (dev-only): run the real lab.html stations in
 * headless Chromium and print which station fails. */
const path = require('node:path');
const { chromium } = require('playwright-core');
const serverChromium = require('@sparticuz/chromium');
require('./chromium-env.cjs').ensureChromiumLibs();
const { start } = require('./static-server.cjs');

(async () => {
  const server = await start({ root: path.resolve(__dirname, '..') });
  const executablePath = await serverChromium.executablePath();
  const args = serverChromium.args.filter((a) => !['--single-process', '--disable-web-security', '--allow-running-insecure-content', '--disable-site-isolation-trials'].includes(a));
  const browser = await chromium.launch({ headless: true, executablePath, args });
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' });
  const page = await context.newPage();
  await context.route('**/*', (r) => { const u = r.request().url(); if (u.startsWith(server.origin) || u.startsWith('data:') || u.startsWith('blob:')) return r.continue(); return r.abort(); });
  await page.goto(server.origin + '/lab.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(1500);
  await page.evaluate(() => { try { window.SDP.LiveLab.runAll && window.SDP.LiveLab.runAll(); } catch (e) {} });
  let s;
  for (let t = 0; t < 60; t++) {
    await page.waitForTimeout(1000);
    s = await page.evaluate(() => ({
      pass: (document.getElementById('labScorePass') || {}).textContent,
      fail: (document.getElementById('labScoreFail') || {}).textContent,
      pack: (document.getElementById('labPackStatus') || {}).textContent,
      badge: (document.getElementById('labScoreBadge') || {}).textContent
    }));
    if (s.pack && String(s.pack).indexOf('✓') === 0) break;
  }
  console.log('lab state:', JSON.stringify(s));
  const fails = await page.evaluate(() => {
    const out = [];
    document.querySelectorAll('[data-labrecord]').forEach((n) => { if (String(n.textContent).indexOf('✗') >= 0 || String(n.textContent).indexOf('FAIL') >= 0) out.push(String(n.textContent).slice(0, 130)); });
    if (!out.length) document.querySelectorAll('.lab-record, .lab-row, li').forEach((n) => { const t = String(n.textContent); if (t.indexOf('✗') >= 0) out.push(t.slice(0, 130)); });
    return out;
  });
  console.log('failing rows:', JSON.stringify(fails.slice(0, 6)));
  await browser.close();
  await server.close();
})().catch((e) => { console.error('CRASH', e.message); process.exit(2); });
