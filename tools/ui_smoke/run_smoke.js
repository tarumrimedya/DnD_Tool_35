/**
 * UI smoke suite for the character sheet (index.html) and the campaign Hub (hub.html).
 *
 * Covers: A load, B fixtures x tabs, C escaping probe, D toast, E in-page dialog, F mobile (375px),
 *         G live HP broadcast with a fake Supabase client, H Hub (toast, dialogs, native dialog count).
 * Runs offline: a tiny static server serves the repo root, Chromium runs in local mode
 * (localStorage dnd35_local_mode=true). CDN / external network failures are ignored and counted.
 *
 * Run (from the repo root, needs Docker):  powershell -File tools/ui_smoke/run.ps1
 * Exit code 0 = all PASS (KNOWN_FAIL does not fail the run), 1 = any FAIL.
 *
 * Add a check: write `await check('X. name', async () => { ... return 'short detail'; });` below.
 * Throw (or assert()) to fail. Pass `{ known: 'one-line reason' }` as 3rd arg to record an app bug
 * without failing the run. Use newSheetPage() / loadFixture(page, file) for a fresh sheet.
 */
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..', '..');
const FIXTURE_DIR = path.join(ROOT, 'tools', 'fixtures');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2'
};

let BASE = '';
let browser = null;
let ignoredNet = 0;
const results = [];
const openPages = [];

// ---------------------------------------------------------------- server
function startServer() {
  const server = http.createServer((req, res) => {
    try {
      const urlPath = decodeURIComponent(req.url.split('?')[0].split('#')[0]);
      const file = path.resolve(ROOT, '.' + urlPath);
      if (file !== ROOT && !file.startsWith(ROOT + path.sep)) { res.writeHead(404); res.end(); return; }
      const mime = MIME[path.extname(file).toLowerCase()];
      if (!mime || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { 'Content-Type': mime, 'Cache-Control': 'no-store' });
      fs.createReadStream(file).pipe(res);
    } catch (e) { res.writeHead(500); res.end(); }
  });
  return new Promise(resolve => server.listen(0, '127.0.0.1', () => {
    BASE = 'http://127.0.0.1:' + server.address().port;
    resolve(server);
  }));
}

// ---------------------------------------------------------------- helpers
const sleep = ms => new Promise(r => setTimeout(r, ms));
function assert(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); }
const isLocalUrl = u => !u || u.startsWith(BASE) || u.startsWith('data:') || u.startsWith('blob:');

/** Opens a page in the given context with error collection. Returns the page; errors live on page.__errs. */
async function openPage(context, url, { local = true } = {}) {
  const page = await context.newPage();
  page.__errs = { page: [], console: [] };
  page.on('pageerror', e => page.__errs.page.push(String(e && e.message || e)));
  page.on('console', m => {
    if (m.type() !== 'error') return;
    const loc = m.location() || {};
    const text = m.text();
    if (/favicon\.ico/.test(loc.url || '') || /favicon\.ico/.test(text)) return;
    if (!isLocalUrl(loc.url)) { ignoredNet++; return; }
    if (/Failed to load resource/.test(text) && !isLocalUrl(loc.url)) { ignoredNet++; return; }
    page.__errs.console.push(text + (loc.url ? ' @ ' + loc.url : ''));
  });
  page.on('requestfailed', req => { if (!isLocalUrl(req.url())) ignoredNet++; });
  page.__navs = [];
  const t0 = Date.now();
  const ev = s => page.__navs.push(`${s}@${Date.now() - t0}ms`);
  page.on('crash', () => ev('CRASH'));
  page.on('close', () => ev('close'));
  page.on('domcontentloaded', () => ev('dcl'));
  page.on('load', () => ev('load'));
  page.on('framenavigated', f => ev((f === page.mainFrame() ? 'nav:' : 'subnav:') + f.url().replace(BASE, '')));
  page.on('framedetached', () => ev('framedetached'));
  if (process.env.SMOKE_DIAG === '1') {
    const cdp = await context.newCDPSession(page);
    for (const m of ['Runtime', 'Page', 'Inspector', 'Log']) await cdp.send(m + '.enable').catch(() => {});
    for (const n of ['Runtime.executionContextDestroyed', 'Runtime.executionContextsCleared', 'Inspector.targetCrashed', 'Inspector.detached', 'Page.frameStartedLoading', 'Page.frameNavigated', 'Page.frameDetached', 'Page.navigatedWithinDocument', 'Page.frameRequestedNavigation', 'Log.entryAdded'])
      cdp.on(n, p => ev('cdp:' + n.replace(/^[A-Za-z]+\./, '') + (n === 'Log.entryAdded' ? ':' + String(p.entry.text).slice(0, 60) : n === 'Runtime.executionContextDestroyed' ? ':' + p.executionContextId : n === 'Page.frameRequestedNavigation' ? ':' + p.reason + ':' + p.url : '')));
  }
  openPages.push(page);
  await page.goto(BASE + url, { waitUntil: 'load' });
  return page;
}

async function newContext(opts = {}) {
  const context = await browser.newContext(opts);
  // Block external hosts quickly so a missing network never stalls a page.
  await context.route(u => !isLocalUrl(u.toString()), r => r.abort());
  await context.addInitScript(() => { try { localStorage.setItem('dnd35_local_mode', 'true'); } catch (e) { /* ignore */ } });
  return context;
}

// Wait for the sheet's own boot (char_hud.js DOMContentLoaded: SRD compendium init -> loadInitialData -> renderAll),
// marked by <html data-sheet-boot="ready">. Loading a fixture earlier derives it without race / template
// modifiers (wrong Hit Points) and races the boot's own character load.
async function waitSheetReady(page) {
  await page.waitForFunction(() => document.documentElement.dataset.sheetBoot === 'ready'
    && typeof CharStore !== 'undefined' && typeof renderAll === 'function' && typeof switchTab === 'function', null, { timeout: 30000 });
}

// The Hub has no boot marker: wait until its helpers exist and the document is complete, then a short quiet
// period so boot-time console / page errors are collected before the first assertNoErrors.
async function waitHubReady(page) {
  await page.waitForFunction(() => document.readyState === 'complete' && typeof showToast === 'function'
    && typeof notify === 'function' && !!window.DnDUI, null, { timeout: 30000 });
  await page.waitForTimeout(800);
}

async function waitSandboxReady(page) {
  await page.waitForFunction(() => document.readyState === 'complete'
    && !!document.querySelector('#fs-topbar') && document.querySelector('#fs-topbar').children.length > 0
    && !!document.querySelector('#fs-live') && document.querySelector('#fs-live').children.length > 0, null, { timeout: 30000 });
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
}

async function newSheetPage(contextOpts, initScript) {
  const context = await newContext(contextOpts);
  if (initScript) await context.addInitScript(initScript);
  const page = await openPage(context, '/index.html');
  await waitSheetReady(page);
  page.__context = context;
  return page;
}

async function loadFixture(page, file) {
  await page.evaluate(async f => {
    const data = await (await fetch('tools/fixtures/' + f)).json();
    CharStore.replaceDoc(data);
    window.character = CharStore.getDoc();
    // `character` is a top-level let in the sheet scripts; keep it in step with the store.
    try { character = CharStore.getDoc(); } catch (e) { /* not assignable */ }
    renderAll();
  }, file);
}

async function tabIds(page) {
  return page.evaluate(() => Array.from(document.querySelectorAll('[role=tabpanel]')).map(e => e.id));
}

async function visitAllTabs(page) {
  const ids = await tabIds(page);
  for (const id of ids) {
    await page.evaluate(i => switchTab(i), id);
    await page.waitForTimeout(60);
  }
  return ids;
}

async function reportLog(page) {
  return page.evaluate(() => (typeof reportError !== 'undefined' && reportError._log) || []);
}

// Diagnostic: main-frame navigations seen by a page (a sheet should navigate exactly once).
function navNote(page) { return page && page.__navs ? ` [page events: ${page.__navs.join(', ')}]` : ''; }

function errSummary(page) {
  const e = page.__errs;
  return `pageErrors=${e.page.length} consoleErrors=${e.console.length}`;
}
function assertNoErrors(page) {
  const e = page.__errs;
  assert(e.page.length === 0, 'page errors: ' + e.page.slice(0, 3).join(' | '));
  assert(e.console.length === 0, 'console errors: ' + e.console.slice(0, 3).join(' | '));
}

async function assertNoViewportOrCardOverflow(page, formatLabel) {
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  const report = await page.evaluate(() => {
    const sw = document.documentElement.scrollWidth;
    const iw = window.innerWidth;
    const cardViolations = [];
    const describeEl = el => {
      const tag = el.tagName.toLowerCase();
      const id = el.id ? '#' + el.id : '';
      const cls = typeof el.className === 'string' && el.className.trim()
        ? '.' + el.className.trim().split(/\s+/).slice(0, 3).join('.')
        : '';
      return `${tag}${id}${cls}`;
    };
    const isVisible = (rect, cs) => {
      if (rect.width <= 0 || rect.height <= 0) return false;
      if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') return false;
      return true;
    };
    const cards = Array.from(document.querySelectorAll('.bg-dndCard'));
    let visibleCards = 0;
    for (const card of cards) {
      const cardRect = card.getBoundingClientRect();
      const cardCs = getComputedStyle(card);
      if (!isVisible(cardRect, cardCs)) continue;
      visibleCards++;
      const cardDesc = describeEl(card);
      const descendants = card.querySelectorAll('button, input, select, [id], .flex, .grid');
      for (const el of descendants) {
        const elCs = getComputedStyle(el);
        const elRect = el.getBoundingClientRect();
        if (!isVisible(elRect, elCs)) continue;
        if (elCs.position === 'fixed' || elCs.position === 'absolute') continue;
        let skip = false;
        let p = el.parentElement;
        while (p && p !== card) {
          const pCs = getComputedStyle(p);
          if (pCs.position === 'fixed' || pCs.position === 'absolute') { skip = true; break; }
          if (pCs.overflowX === 'auto' || pCs.overflowX === 'scroll' || pCs.overflowX === 'hidden') { skip = true; break; }
          p = p.parentElement;
        }
        if (skip) continue;
        if (elRect.right > cardRect.right + 2 || elRect.left < cardRect.left - 2) {
          const leftOver = Math.round(cardRect.left - elRect.left);
          const rightOver = Math.round(elRect.right - cardRect.right);
          cardViolations.push(
            `${describeEl(el)} overflows ${cardDesc} (left:${Math.round(elRect.left)} vs ${Math.round(cardRect.left)} [${leftOver}px], right:${Math.round(elRect.right)} vs ${Math.round(cardRect.right)} [${rightOver}px])`
          );
        }
      }
    }
    return { sw, iw, visibleCards, cardViolations };
  });
  const errors = [];
  if (report.sw > report.iw + 1) {
    errors.push(`horizontal scroll ${report.sw}>${report.iw}`);
  }
  if (report.cardViolations.length > 0) {
    errors.push(...report.cardViolations);
  }
  assert(errors.length === 0, `${formatLabel}: ${errors.slice(0, 5).join(' | ')}`);
  return report;
}

// GitHub Actions annotations: make failures visible without the job log.
const ghEsc = v => String(v).replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
const ghProp = v => ghEsc(v).replace(/:/g, '%3A').replace(/,/g, '%2C');
function annotate(title, detail) {
  if (process.env.GITHUB_ACTIONS !== 'true') return;
  const one = String(detail).replace(/\s+/g, ' ').trim().slice(0, 300);
  console.log(`::error title=${ghProp(title)}::${ghEsc(one)}`);
}

// Harness flake: in CI-like conditions (1-2 vCPU) Playwright occasionally loses the main-world execution context
// of a freshly booted sheet page (page.evaluate: "Execution context was destroyed"). Evidence gathered with
// SMOKE_DIAG=1 (CDP trace): exactly one main-frame navigation, no second DOMContentLoaded, no
// Runtime.executionContextDestroyed, no renderer crash - and the page stays unusable for repeated evaluates, so
// retrying the call on the same page does not help. A fresh page does. The body of a check that builds its own
// page is therefore re-run (max 2 extra attempts), and every occurrence is logged and counted.
let ctxRetries = 0;
const CTX_LOST = /Execution context was destroyed/;
async function retryOnContextLoss(name, fn) {
  for (let attempt = 0; ; attempt++) {
    try { return await fn(); }
    catch (e) {
      if (attempt >= 2 || !CTX_LOST.test(String(e && e.message))) throw e;
      ctxRetries++;
      console.log(`NOTE  ${name}: page execution context lost, retrying with a fresh page (${attempt + 1}/2)${navNote(openPages[openPages.length - 1])}`);
    }
  }
}

async function check(name, fn, opts = {}) {
  const t0 = Date.now();
  let status = 'PASS';
  let detail = '';
  try {
    detail = (await retryOnContextLoss(name, fn)) || '';
  } catch (e) {
    status = opts.known ? 'KNOWN_FAIL' : 'FAIL';
    detail = opts.known ? `${opts.known} [${String(e && e.message || e).split('\n')[0]}]` : String(e && e.message || e).split('\n')[0];
    if (/context was destroyed|Target (page|closed)|crash/i.test(detail)) detail += navNote(openPages[openPages.length - 1]);
  }
  results.push({ name, status });
  console.log(`${status}  ${name}  ${String(detail).slice(0, 300)}`);
  if (status === 'FAIL') annotate(`UI smoke: ${name}`, detail);
  return status;
}

async function closeSheet(page) {
  try { await (page.__context || page.context()).close(); } catch (e) { /* ignore */ }
}

const FIXTURES = fs.readdirSync(FIXTURE_DIR).filter(f => f.endsWith('.json')).sort();
const FIXTURE_03 = FIXTURES.find(f => f.startsWith('03_'));

// Dialog helpers (all in-page)
const dlgOpen = page => page.evaluate(() => { const d = document.getElementById('dndui-dialog'); return !!(d && d.open); });
async function waitDlg(page, open = true) {
  await page.waitForFunction(o => { const d = document.getElementById('dndui-dialog'); return !!(d && d.open) === o; }, open, { timeout: 5000 });
}
const btn = (page, label) => page.locator('#dndui-dialog button', { hasText: new RegExp('^' + label + '$') });

// ---------------------------------------------------------------- main
async function main() {
  const server = await startServer();
  browser = await chromium.launch({ args: ['--no-sandbox'] });

  // A. Load
  {
    const page = await newSheetPage();
    await check('A. sheet loads, core helpers exist', async () => {
      await page.waitForTimeout(500);
      assertNoErrors(page);
      const types = await page.evaluate(() => ({
        reportError: typeof reportError, notify: typeof notify, showToast: typeof showToast,
        confirm: typeof (window.DnDUI && DnDUI.confirm), prompt: typeof (window.DnDUI && DnDUI.prompt)
      }));
      for (const [k, v] of Object.entries(types)) assert(v === 'function', `${k} is ${v}`);
      return errSummary(page);
    });
    await closeSheet(page);
  }

  // J. three.js is loaded on demand. The smoke run blocks the CDN, so the first roll exercises the
  // fallback: the script fails, the roll still records its result, and the script is injected once.
  {
    // The idle warm-up starts >= 1.5 s after the window load event, while the boot marker can arrive later than
    // that on a slow CPU. To keep "boot itself never loads three.js" deterministic, this page reports data-saver
    // (the warm-up is skipped by design); the warm-up path is exercised explicitly below via Dice3D.warmUp().
    const page = await newSheetPage(undefined, () => {
      try { Object.defineProperty(navigator, 'connection', { value: { saveData: true }, configurable: true }); } catch (e) { /* ignore */ }
    });
    await check('J. no three.js at boot; 3D roll falls back when the CDN load fails (CDN blocked)', async () => {
      // newSheetPage already waited for sheetBoot === 'ready'; with the warm-up skipped, nothing may have
      // requested three.js yet.
      const boot = await page.evaluate(() => ({
        three: typeof THREE,
        tags: document.querySelectorAll('script[src*="three.min.js"]').length,
        fetched: performance.getEntriesByType('resource').some(r => /three\.min\.js/.test(r.name))
      }));
      assert(boot.three === 'undefined', 'THREE defined at boot');
      assert(boot.tags === 0 && !boot.fetched, 'three.min.js requested at boot');
      const before = await page.evaluate(() => (window.diceRollHistory || []).length);
      await page.evaluate(() => rollSingleDie(20));
      await page.waitForFunction(n => (window.diceRollHistory || []).length === n + 1, before, { timeout: 10000 });
      await page.evaluate(() => rollSingleDie(6));
      await page.waitForFunction(n => (window.diceRollHistory || []).length === n + 2, before, { timeout: 10000 });
      const after = await page.evaluate(() => ({
        tags: document.querySelectorAll('script[src*="three.min.js"]').length,
        titles: window.diceRollHistory.slice(0, 2).map(e => e.title).join(' / ')
      }));
      assert(after.tags === 1, 'three.min.js injected ' + after.tags + ' times');
      // The background warm-up shares the same load; when it fails it must resolve quietly.
      await page.evaluate(() => window.Dice3D.warmUp());
      const wlog = await reportLog(page);
      assert(wlog.length === 0, 'reportError after warm-up: ' + JSON.stringify(wlog.map(l => l.context + ': ' + l.message)).slice(0, 300));
      assertNoErrors(page);
      return `${after.titles}; ${errSummary(page)}`;
    });
    await closeSheet(page);
  }

  // B. Fixtures x tabs
  for (const f of FIXTURES) {
    await check('B. fixture ' + f + ' x all tabs', async () => {
      const page = await newSheetPage();
      try {
        await loadFixture(page, f);
        const ids = await visitAllTabs(page);
        await page.waitForTimeout(200);
        const log = await reportLog(page);
        assertNoErrors(page);
        assert(log.length === 0, 'reportError._log: ' + JSON.stringify(log.map(l => l.context + ': ' + l.message)).slice(0, 400));
        return `${ids.length} tabs, ${errSummary(page)}`;
      } finally { await closeSheet(page); }
    });
  }

  // C. Escaping probe: payload in every display string of the document, then tabs and detail views.
  // Fixture 03 has no spells and no inventory, so C2 repeats the probe on the wizard fixture (04).
  async function runEscapingProbe(file) {
    const page = await newSheetPage();
    try {
      await loadFixture(page, file);
      // Canary: prove the detector sees a raw probe element before trusting a zero.
      const canary = await page.evaluate(() => {
        const host = document.querySelector('[role=tabpanel]');
        const el = document.createElement('div');
        el.innerHTML = '<i class="xss-probe">x</i>';
        host.appendChild(el);
        const n = document.querySelectorAll('.xss-probe').length;
        el.remove();
        return n;
      });
      assert(canary === 1, 'canary: detector counted ' + canary + ' (expected 1)');

      const seeded = await page.evaluate(() => {
        const P = 'PROBE<i class="xss-probe">x</i>"\'&';
        const KEYS = new Set(['name', 'label', 'title', 'desc', 'description', 'source', 'notes', 'text']);
        const skip = k => k === 'id' || k === 'baseItemId' || k === '_hubId' || /Id$/.test(k);
        const c = CharStore.getDoc();
        let n = 0;
        const walk = o => {
          if (Array.isArray(o)) {
            o.forEach((v, i) => { if (typeof v === 'string') { o[i] = P; n++; } else if (v && typeof v === 'object') walk(v); });
          } else if (o && typeof o === 'object') {
            for (const k of Object.keys(o)) {
              const v = o[k];
              if (typeof v === 'string') { if (KEYS.has(k) && !skip(k)) { o[k] = P; n++; } }
              else if (v && typeof v === 'object') {
                // Arrays of plain strings are display lists only under these keys (feats may be strings).
                if (Array.isArray(v) && !['feats', 'specialAbilities', 'spells', 'knownSpells', 'spellbook'].includes(k)) {
                  v.forEach(x => { if (x && typeof x === 'object') walk(x); });
                } else walk(v);
              }
            }
          }
        };
        walk(c);
        // Seed an inventory weapon so the Inventory-only weapon picker (onSrdSpotlightInput) has a row to render.
        if (!Array.isArray(c.inventory)) c.inventory = [];
        c.inventory.push({ id: 'probe-wpn', name: P, type: 'Weapon', category: 'Weapon', dice: '1d8' });
        n++;
        window.character = c;
        try { character = c; } catch (e) { /* ignore */ }
        renderAll();
        return n;
      });

      await visitAllTabs(page);
      await page.waitForTimeout(200);
      const count = () => page.evaluate(() => document.querySelectorAll('.xss-probe').length);
      const tabProbes = await count();

      // Detail views and modals reachable with one call each.
      const views = await page.evaluate(() => {
        const out = [];
        let last = document.querySelectorAll('.xss-probe').length;
        const run = (label, fn) => {
          let err = null;
          try { fn(); } catch (e) { err = String(e && e.message || e); }
          const now = document.querySelectorAll('.xss-probe').length;
          out.push({ label, err, added: now - last });
          last = now;
        };
        const c = CharStore.getDoc();
        const nm = x => (typeof x === 'string' ? x : x && x.name);
        run('onSrdSpotlightInput', () => onSrdSpotlightInput(''));
        (c.feats || []).slice(0, 3).forEach((f, i) => run('showFeatDetail feat#' + i, () => showFeatDetail(nm(f))));
        (c.specialAbilities || []).slice(0, 3).forEach((a, i) => run('showFeatDetail ability#' + i, () => showFeatDetail(nm(a), null, 'ability')));
        Object.keys(c.bodySlots || {}).forEach(k => run('openSlotEquipModal ' + k, () => openSlotEquipModal(k)));
        [['openWeaponProfileModal', () => openWeaponProfileModal()],
         ['openSpellManeuverPickerModal', () => openSpellManeuverPickerModal('Spell')],
         ['openAddPoolItemModal', () => openAddPoolItemModal()],
         ['openFeatPickerModal', () => openFeatPickerModal()],
         ['openAddBuffModal', () => openAddBuffModal()]
        ].forEach(([l, f]) => run(l, f));
        return out;
      });
      await page.waitForTimeout(200);

      const r = await page.evaluate(() => {
        const text = document.body.innerText;
        const bad = [];
        document.querySelectorAll('*').forEach(el => {
          for (const a of el.attributes) {
            if (/^on/i.test(a.name)) {
              try { new Function(a.value); } catch (e) { if (e instanceof SyntaxError) bad.push(`${el.tagName}.${a.name}: ${a.value.slice(0, 80)}`); }
            }
          }
        });
        return { probes: document.querySelectorAll('.xss-probe').length, dbl: /&amp;lt;|&lt;i/.test(text), bad };
      });
      const leaking = views.filter(v => v.added > 0).map(v => v.label);
      const viewErrs = views.filter(v => v.err).map(v => v.label + ': ' + v.err);
      assert(tabProbes === 0, `${tabProbes} .xss-probe elements after tab render (unescaped HTML)`);
      assert(leaking.length === 0, 'unescaped HTML in views: ' + leaking.join(', '));
      assert(r.probes === 0, `${r.probes} .xss-probe elements (unescaped HTML)`);
      assert(!r.dbl, 'double-escaped text found');
      assert(r.bad.length === 0, `${r.bad.length} inline handlers fail to compile, e.g. ${r.bad.slice(0, 2).join(' || ')}`);
      assertNoErrors(page);
      return `canary=1, ${seeded} strings probed, ${views.length} views (${viewErrs.length} threw${viewErrs.length ? ': ' + viewErrs.slice(0, 3).join(' | ') : ''}), ${errSummary(page)}`;
    } finally { await closeSheet(page); }
  }
  await check('C1. escaping probe (fixture 03)', () => runEscapingProbe(FIXTURE_03));
  await check('C2. escaping probe (fixture 04, caster)', () => runEscapingProbe(FIXTURES.find(f => f.startsWith('04_'))));

  // D. Toast
  {
    const page = await newSheetPage();
    await check('D1. showToast escapes HTML, role=status', async () => {
      await page.evaluate(() => showToast('<i class="xss-probe">x</i>', 'error', { wrap: true }));
      await page.waitForFunction(() => document.querySelector('.dice-toast-item'), null, { timeout: 5000 });
      const r = await page.evaluate(() => ({
        probes: document.querySelectorAll('.xss-probe').length,
        items: document.querySelectorAll('.dice-toast-item').length,
        role: (document.getElementById('dice-top-toast-container') || {}).getAttribute && document.getElementById('dice-top-toast-container').getAttribute('role')
      }));
      assert(r.probes === 0, 'unescaped toast HTML');
      assert(r.items >= 1, 'no .dice-toast-item');
      assert(r.role === 'status', 'container role=' + r.role);
      return 'ok';
    });
    await check('D2. notify drops duplicate status icon', async () => {
      const text = await page.evaluate(async () => {
        document.querySelectorAll('.dice-toast-item').forEach(e => e.remove());
        notify('⚠️ Saved', 'success');
        for (let i = 0; i < 100 && !document.querySelector('.dice-toast-item'); i++) await new Promise(r => setTimeout(r, 50));
        return document.querySelector('.dice-toast-item').innerText;
      });
      const count = (text.match(/⚠/g) || []).length;
      assert(count === 0 || !text.trim().startsWith('⚠'), 'toast starts with warning icon: ' + JSON.stringify(text));
      assert(count <= 1, 'warning icon appears ' + count + ' times: ' + JSON.stringify(text));
      return JSON.stringify(text.replace(/\s+/g, ' ').slice(0, 60));
    });
    await closeSheet(page);
  }

  // E. Dialog
  {
    const page = await newSheetPage();
    const open = (src) => page.evaluate(s => { window.__r = undefined; (0, eval)(s).then(v => { window.__r = { v }; }); }, src);
    const result = async () => { await page.waitForFunction(() => window.__r !== undefined, null, { timeout: 5000 }); return page.evaluate(() => window.__r.v); };

    await check('E1. default confirm: focus Confirm, click -> true, closes', async () => {
      await open("DnDUI.confirm('Proceed?')");
      await waitDlg(page);
      const f = await page.evaluate(() => document.activeElement.textContent.trim());
      assert(f === 'Confirm', 'focus on ' + f);
      await btn(page, 'Confirm').click();
      assert((await result()) === true, 'did not resolve true');
      await waitDlg(page, false);
      return 'ok';
    });

    await check('E2. danger confirm: focus Cancel, rose border, Cancel -> false', async () => {
      await open("DnDUI.confirm('Delete?', { tone: 'danger' })");
      await waitDlg(page);
      const r = await page.evaluate(() => ({
        f: document.activeElement.textContent.trim(),
        rose: /border-rose/.test(document.querySelector('#dndui-dialog > div').className)
      }));
      assert(r.f === 'Cancel', 'focus on ' + r.f);
      assert(r.rose, 'no rose border class on card');
      await btn(page, 'Cancel').click();
      assert((await result()) === false, 'did not resolve false');
      return 'ok';
    });

    await check('E3. Escape cancels, document keydown not fired', async () => {
      await page.evaluate(() => { window.__esc = 0; document.addEventListener('keydown', e => { if (e.key === 'Escape') window.__esc++; }); });
      await open("DnDUI.confirm('Esc?')");
      await waitDlg(page);
      await page.keyboard.press('Escape');
      assert((await result()) === false, 'did not resolve false');
      await waitDlg(page, false);
      const n = await page.evaluate(() => window.__esc);
      assert(n === 0, 'document keydown listener fired ' + n + 'x');
      return 'ok';
    });

    await check('E4. backdrop click ignored <300ms, cancels after 350ms', async () => {
      // The 300 ms guard is wall-clock; on a slow CPU the mouse click can arrive after it. Timestamp the open in
      // the page and only judge an "early" click if it provably landed inside the window (retry otherwise).
      let early = false;
      for (let attempt = 0; attempt < 5 && !early; attempt++) {
        await page.evaluate(() => { window.__r = undefined; window.__t0 = Date.now(); DnDUI.confirm('Backdrop?').then(v => { window.__r = { v }; }); });
        await page.mouse.click(4, 4);
        const elapsed = await page.evaluate(() => Date.now() - window.__t0);
        if (elapsed < 250) {
          early = true;
          assert(await dlgOpen(page), 'early backdrop click closed the dialog');
          assert((await page.evaluate(() => window.__r)) === undefined, 'early click resolved');
        } else {
          // Too slow to prove anything: dismiss (may already be cancelled by the click) and try again.
          await page.waitForFunction(() => window.__r !== undefined || (document.getElementById('dndui-dialog') || {}).open, null, { timeout: 5000 });
          if (await dlgOpen(page)) { await page.keyboard.press('Escape'); }
          await waitDlg(page, false);
        }
      }
      assert(early, 'could not land a click inside the 300 ms window in 5 attempts (CPU too slow)');
      await page.waitForFunction(() => Date.now() - window.__t0 >= 350, null, { timeout: 5000 });
      await page.mouse.click(4, 4);
      assert((await result()) === false, 'late backdrop click did not cancel');
      return 'ok';
    });

    await check('E5. queued confirms show one at a time', async () => {
      await page.evaluate(() => {
        window.__q = [];
        DnDUI.confirm('First?').then(v => window.__q.push(['first', v]));
        DnDUI.confirm('Second?').then(v => window.__q.push(['second', v]));
      });
      await waitDlg(page);
      let r = await page.evaluate(() => ({ n: document.querySelectorAll('#dndui-dialog').length, m: document.getElementById('dndui-dialog-msg').textContent }));
      assert(r.n === 1 && r.m === 'First?', `first stage: n=${r.n} msg=${r.m}`);
      await btn(page, 'Confirm').click();
      await page.waitForFunction(() => { const m = document.getElementById('dndui-dialog-msg'); return m && m.textContent === 'Second?'; }, null, { timeout: 5000 });
      r = await page.evaluate(() => ({ n: document.querySelectorAll('#dndui-dialog').length, q: window.__q }));
      assert(r.n === 1, 'more than one #dndui-dialog');
      await btn(page, 'Cancel').click();
      await page.waitForFunction(() => window.__q.length === 2, null, { timeout: 5000 });
      const q = await page.evaluate(() => window.__q);
      assert(JSON.stringify(q) === JSON.stringify([['first', true], ['second', false]]), 'results ' + JSON.stringify(q));
      return 'ok';
    });

    await check('E6. prompt: validate inline, Enter submits, Cancel -> null, 16px/44px input', async () => {
      await open("DnDUI.prompt('Name?', '', { validate: v => v === 'ok' ? '' : 'Bad value' })");
      await waitDlg(page);
      const m = await page.evaluate(() => { const i = document.querySelector('#dndui-dialog input'); const cs = getComputedStyle(i); return { fs: cs.fontSize, h: i.getBoundingClientRect().height }; });
      assert(m.fs === '16px', 'font-size ' + m.fs);
      assert(m.h >= 44, 'height ' + m.h);
      await page.fill('#dndui-dialog input', 'x');
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => { const a = document.querySelector('#dndui-dialog [role=alert]'); return !!(a && a.textContent); }, null, { timeout: 5000 });
      const err = await page.evaluate(() => (document.querySelector('#dndui-dialog [role=alert]') || {}).textContent);
      assert(err === 'Bad value', 'inline error: ' + err);
      assert(await dlgOpen(page), 'closed despite validation error');
      await page.fill('#dndui-dialog input', 'ok');
      await page.keyboard.press('Enter');
      assert((await result()) === 'ok', 'Enter did not submit value');
      await open("DnDUI.prompt('Name?', 'abc')");
      await waitDlg(page);
      await btn(page, 'Cancel').click();
      assert((await result()) === null, 'Cancel did not resolve null');
      return 'ok';
    });

    await check('E7. real path: clearDiceHistory opens dialog, Cancel keeps history', async () => {
      await loadFixture(page, FIXTURE_03);
      await page.evaluate(() => {
        window.diceRollHistory = [{ title: 'Probe', formula: '1d20', breakdown: '[10]', total: 10, timestamp: '00:00', id: 'p1' }];
        window.__r = undefined;
        clearDiceHistory();
      });
      await waitDlg(page);
      await btn(page, 'Cancel').click();
      await waitDlg(page, false);
      const n = await page.evaluate(() => window.diceRollHistory.length);
      assert(n === 1, 'history length ' + n);
      return 'ok';
    });
    await closeSheet(page);
  }

  // F. Mobile
  {
    const page = await newSheetPage({ viewport: { width: 375, height: 812 } });
    await loadFixture(page, FIXTURE_03);
    await check('F1. mobile 375px: no horizontal scroll on any tab', async () => {
      const ids = await tabIds(page);
      const bad = [];
      for (const id of ids) {
        // switch, then let layout settle for two animation frames (condition, not a fixed sleep)
        await page.evaluate(async i => { switchTab(i); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); }, id);
        const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
        if (m.sw > m.iw + 1) bad.push(`${id}:${m.sw}>${m.iw}`);
      }
      assert(bad.length === 0, 'overflow on ' + bad.join(', '));
      return ids.length + ' tabs';
    });
    await check('F2. mobile 375px: danger confirm card fits viewport', async () => {
      await page.evaluate(() => { DnDUI.confirm('A fairly long confirmation message for a narrow phone screen to wrap properly?', { tone: 'danger' }); });
      await waitDlg(page);
      const r = await page.evaluate(() => { const b = document.querySelector('#dndui-dialog > div').getBoundingClientRect(); return { l: b.left, r: b.right, iw: window.innerWidth }; });
      assert(r.l >= 0 && r.r <= r.iw, `card ${Math.round(r.l)}..${Math.round(r.r)} vs ${r.iw}`);
      await btn(page, 'Cancel').click();
      return `${Math.round(r.l)}..${Math.round(r.r)} of ${r.iw}`;
    });
    await check('F3. Settings Error Log: last section, entry escaped, Clear empties it (375px)', async () => {
      try {
        await page.evaluate(() => { localStorage.removeItem('dnd_error_log'); reportError('Smoke diagnostics', new Error('<b>x</b>')); openSettingsModal('sources'); });
        const r = await page.evaluate(() => {
          const sec = document.getElementById('calm-error-log-section') || document.getElementById('error-log-section');
          const body = sec.parentElement;
          return {
            last: body.lastElementChild === sec,
            injected: !!sec.querySelector('[data-error-log-list] span b, [data-error-log-list] b b'),
            text: sec.querySelector('[data-error-log-list]').textContent,
            sw: document.documentElement.scrollWidth, iw: window.innerWidth
          };
        });
        assert(r.last, 'Error Log is not the last Settings section');
        assert(!r.injected && r.text.includes('<b>x</b>'), 'entry not escaped: ' + r.text.slice(0, 120));
        assert(r.sw <= r.iw + 1, `horizontal scroll ${r.sw}>${r.iw}`);
        const clearSel = await page.evaluate(() => document.querySelector('#calm-error-log-section [data-error-log-clear]') ? '#calm-error-log-section [data-error-log-clear]' : '#error-log-section [data-error-log-clear]');
        await page.locator(clearSel).click();
        await waitDlg(page);
        await btn(page, 'Confirm').click();
        await waitDlg(page, false);
        await page.waitForTimeout(80);
        const after = await page.evaluate(() => ({
          text: (document.querySelector('#calm-error-log-section [data-error-log-list], #error-log-section [data-error-log-list]')?.textContent || '').trim(),
          stored: localStorage.getItem('dnd_error_log'), mem: reportError._log.length
        }));
        assert(after.text === 'No errors recorded.', 'empty state missing: ' + after.text);
        assert(after.stored === null && after.mem === 0, 'log not cleared');
        return 'ok';
      } finally {
        await page.evaluate(() => { reportError._log = []; try { localStorage.removeItem('dnd_error_log'); } catch (_) {} closeSettingsModal(); });
      }
    });
    await closeSheet(page);
  }

  // G. Live HP with fake Supabase
  await check('G. live HP: join, send once, hub event applied, stale/own ignored', async () => {
    const page = await newSheetPage();
    try {
      await loadFixture(page, FIXTURE_03);
      await page.evaluate(() => {
        window.__joined = []; window.__handlers = {}; window.__sent = [];
        const fake = {
          channel(topic, opts) {
            window.__joined.push({ topic, opts });
            const ch = {
              on(type, filter, handler) {
                const evName = filter && filter.event ? String(filter.event) : '';
                if (!evName || evName === 'hp') window.__handlers[topic] = handler;
                if (evName) window.__handlers[topic + ':' + evName] = handler;
                return ch;
              },
              subscribe(cb) { setTimeout(() => cb('SUBSCRIBED'), 10); return ch; },
              send(m) { window.__sent.push({ topic, payload: m.payload }); return Promise.resolve('ok'); }
            };
            return ch;
          },
          realtime: { setAuth: async () => {} },
          removeChannel() {}
        };
        SupabaseAuth.isLocalMode = () => false;
        SupabaseAuth.getUser = async () => ({ id: 'u1' });
        SupabaseAuth.upsertUserCharacter = async () => null;
        SupabaseAuth.getClient = () => fake;
      });
      // Settle: HP is re-derived shortly after a fixture load (max 104 -> 92 for fixture 03), then a quiet save
      // (no player broadcast) records the settled HP as the baseline.
      const ownHp = JSON.parse(fs.readFileSync(path.join(FIXTURE_DIR, FIXTURE_03), 'utf8')).hp || {};
      await page.waitForFunction(h => character.hp.max === h.max && character.hp.current === h.current, ownHp, { timeout: 20000 });
      await page.waitForTimeout(300); // quiet period after the settled value (no further re-derive expected)
      await page.evaluate(() => saveStateToStorage(false));
      await page.evaluate(() => initHpLiveSync());
      await page.waitForFunction(() => window.__joined.length >= 1 && window.__handlers['hp:user:u1'], null, { timeout: 10000 });
      await page.waitForTimeout(100); // let the fake SUBSCRIBED callback (setTimeout 10) run
      const j =await page.evaluate(() => window.__joined.map(x => ({ topic: x.topic, priv: x.opts && x.opts.config && x.opts.config.private })));
      assert(j.length === 1 && j[0].topic === 'hp:user:u1' && j[0].priv === true, 'join ' + JSON.stringify(j));

      await page.evaluate(() => { character.hp.current -= 5; saveStateToStorage(true); });
      await page.waitForFunction(() => window.__sent.length >= 1, null, { timeout: 10000 }).catch(() => {});
      await page.waitForTimeout(150); // window for an unexpected duplicate send
      let sent = await page.evaluate(() => window.__sent);
      assert(sent.length === 1, 'sent ' + sent.length + ' after HP change');
      assert(sent[0].payload.source === 'sheet' && sent[0].payload.delta === -5, 'payload ' + JSON.stringify(sent[0].payload));

      await page.evaluate(() => saveStateToStorage(true));
      await page.waitForTimeout(150);
      sent = await page.evaluate(() => window.__sent);
      assert(sent.length === 1, 'save without HP change sent ' + (sent.length - 1) + ' extra: ' + JSON.stringify(sent.slice(1).map(s => s.payload)));

      // newer hub event
      await page.evaluate(() => { document.querySelectorAll('.dice-toast-item').forEach(e => e.remove()); });
      const hubTs = await page.evaluate(() => {
        const ts = Date.now() + 5000;
        window.__id = character._hubId || character.id;
        window.__handlers['hp:user:u1']({ payload: { source: 'hub', charId: window.__id, charName: character.name, currentHp: 7, tempHp: 3, maxHp: character.hp.max, delta: -4, ts, senderId: 'other_tab' } });
        return ts;
      });
      await page.waitForFunction(() => character.hp.current === 7 && document.querySelectorAll('.dice-toast-item').length >= 1, null, { timeout: 10000 }).catch(() => {});
      await page.waitForTimeout(150); // window for an unexpected re-send
      let st = await page.evaluate(() => ({ cur: character.hp.current, tmp: character.hp.temp, toasts: document.querySelectorAll('.dice-toast-item').length, sent: window.__sent.length }));
      assert(st.cur === 7 && st.tmp === 3, `hub event not applied: cur=${st.cur} temp=${st.tmp}`);
      assert(st.toasts >= 1, 'no toast after hub event');
      assert(st.sent === 1, 'hub event was re-sent (' + st.sent + ' sends)');

      // older event ignored
      await page.evaluate(() => window.__handlers['hp:user:u1']({ payload: { source: 'hub', charId: window.__id, currentHp: 1, tempHp: 0, maxHp: 50, delta: -6, ts: 1000, senderId: 'other_tab' } }));
      // own sender echo ignored (newer ts so only the senderId filter can stop it)
      await page.evaluate(ts => window.__handlers['hp:user:u1']({ payload: { source: 'hub', charId: window.__id, currentHp: 2, tempHp: 0, maxHp: 50, delta: -5, ts: ts + 1000, senderId: SupabaseAuth.getHpLiveSenderId() } }), hubTs);
      await page.waitForTimeout(200);
      st = await page.evaluate(() => ({ cur: character.hp.current, tmp: character.hp.temp, sent: window.__sent.length }));
      assert(st.cur === 7 && st.tmp === 3, `stale/own event applied: cur=${st.cur} temp=${st.tmp}`);
      assert(st.sent === 1, 'extra sends: ' + st.sent);
      return 'join ok, 1 send, hub applied, stale+own ignored';
    } finally { await closeSheet(page); }
  });

  // I. HP settles after a fixture load (records hp.max / current right after load and 1.5 s later)
  {
    const readings = [];
    for (const f of FIXTURES) {
      const own = JSON.parse(fs.readFileSync(path.join(FIXTURE_DIR, f), 'utf8')).hp || {};
      await retryOnContextLoss('I. ' + f, async () => {
      const page = await newSheetPage();
      try {
        const first = await page.evaluate(async fx => {
          const data = await (await fetch('tools/fixtures/' + fx)).json();
          CharStore.replaceDoc(data);
          window.character = CharStore.getDoc();
          try { character = CharStore.getDoc(); } catch (e) { /* ignore */ }
          renderAll();
          return { max: character.hp.max, cur: character.hp.current };
        }, f);
        // Settle: wait until HP equals the fixture's own value (up to 20 s on a slow CPU), then a short quiet
        // period so a late re-derive that moves it away again is still caught. A timeout falls through and the
        // check below reports the unsettled value.
        await page.waitForFunction(h => character.hp.max === h.max && character.hp.current === h.current, own, { timeout: 20000 }).catch(() => {});
        await page.waitForTimeout(1500);
        const last = await page.evaluate(() => ({ max: character.hp.max, cur: character.hp.current }));
        readings.push({ f: f.slice(0, 2), own, first, last });
      } finally { await closeSheet(page); }
      });
    }
    const fmt = r => `${r.f}: own ${r.own.max}/${r.own.current}, first ${r.first.max}/${r.first.cur}, after 1.5s ${r.last.max}/${r.last.cur}`;
    const transient = readings.some(r => r.first.max !== r.own.max || r.first.cur !== r.own.current);
    await check('I. fixture HP settles (max/current)', async () => {
      const detail = readings.map(fmt).join(' ; ');
      const unsettled = readings.filter(r => r.last.max !== r.own.max || r.last.cur !== r.own.current);
      assert(unsettled.length === 0, 'final HP differs from fixture: ' + unsettled.map(fmt).join(' ; '));
      assert(!transient, 'transient derived HP after load: ' + detail);
      return detail;
    });
  }

  // H. Hub
  {
    const context = await newContext();
    let page = null;
    let nativeDialogs = 0;
    await check('H1. hub loads; notify -> escaped in-page toast (role=status), no native dialog', async () => {
      page = await openPage(context, '/hub.html');
      page.on('dialog', d => { nativeDialogs++; d.dismiss().catch(() => {}); });
      await waitHubReady(page);
      assertNoErrors(page);
      const t = await page.evaluate(() => typeof showToast);
      assert(t === 'function', 'typeof showToast = ' + t);
      await page.evaluate(() => { setTimeout(() => notify('<i class="xss-probe">x</i>', 'error'), 0); });
      await page.waitForFunction(() => document.querySelector('#dice-top-toast-container .dice-toast-item'), null, { timeout: 10000 });
      const r = await page.evaluate(() => {
        const c = document.getElementById('dice-top-toast-container');
        const item = c && c.querySelector('.dice-toast-item');
        return {
          probes: document.querySelectorAll('.xss-probe').length,
          role: c && c.getAttribute('role'),
          text: item ? item.innerText : ''
        };
      });
      assert(nativeDialogs === 0, 'native dialog fired ' + nativeDialogs + 'x');
      assert(r.probes === 0, `${r.probes} .xss-probe elements (unescaped toast HTML)`);
      assert(r.role === 'status', 'container role=' + r.role);
      assert(/<i class="xss-probe">x<\/i>/.test(r.text), 'toast text ' + JSON.stringify(r.text));
      return errSummary(page);
    });
    await check('H2. hub DnDUI.confirm opens #dndui-dialog', async () => {
      assert(page, 'hub page missing');
      await page.evaluate(() => { window.__r = undefined; DnDUI.confirm('Hub?').then(v => { window.__r = { v }; }); });
      await waitDlg(page);
      await btn(page, 'Confirm').click();
      await page.waitForFunction(() => window.__r !== undefined, null, { timeout: 5000 });
      assert((await page.evaluate(() => window.__r.v)) === true, 'did not resolve true');
      return 'ok';
    });
    await check('H4. hub Delete Character: danger dialog, Cancel keeps the character, Delete removes it', async () => {
      assert(page, 'hub page missing');
      await page.evaluate(() => {
        state.characters.push({ id: 'smoke_del_c', name: 'Smoke Hero', race: 'Human', classes: 'Fighter 1', level: 1, campaignId: null });
        window.__d = deleteCharacter('smoke_del_c');
      });
      await waitDlg(page);
      const look = await page.evaluate(() => ({
        rose: /border-rose/.test(document.querySelector('#dndui-dialog > div').className),
        title: document.getElementById('dndui-dialog-title').textContent
      }));
      assert(look.rose, 'delete dialog is not the danger tone');
      await btn(page, 'Cancel').click();
      await page.evaluate(() => window.__d);
      assert(await page.evaluate(() => state.characters.some(c => c.id === 'smoke_del_c')), 'Cancel deleted the character');
      await page.evaluate(() => { window.__d = deleteCharacter('smoke_del_c'); });
      await waitDlg(page);
      await btn(page, 'Delete').click();
      await page.evaluate(() => window.__d);
      assert(!(await page.evaluate(() => state.characters.some(c => c.id === 'smoke_del_c'))), 'Delete kept the character');
      assert(nativeDialogs === 0, 'native dialog fired ' + nativeDialogs + 'x');
      assertNoErrors(page);
      return 'title=' + look.title;
    });
    await context.close();
  }

  // H3. Static guard: no native alert / confirm / prompt left in the Hub files.
  await check('H3. hub.html, hub_dice.js, hub_notes.js: no native alert/confirm/prompt', async () => {
    const out = [];
    for (const f of ['hub.html', 'hub_dice.js', 'hub_notes.js']) {
      const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
      const hits = src.match(/(?:\bwindow\.|(?<![\w.$]))(?:alert|confirm|prompt)\s*\(/g) || [];
      assert(hits.length === 0, `${f}: expected 0 native dialog calls, found ${hits.length}`);
      out.push(`${f}=0`);
    }
    return out.join(' ');
  });

  // H5. Hub at 375 px: a long toast and a danger confirm card fit inside the viewport width.
  {
    const context = await newContext({ viewport: { width: 375, height: 812 } });
    await check('H5. hub mobile 375px: toast and confirm card fit viewport', async () => {
      const page = await openPage(context, '/hub.html');
      await waitHubReady(page);
      await page.evaluate(() => notify('A fairly long Hub notification for a narrow phone screen that has to wrap across several lines without overflowing.', 'warning'));
      await page.waitForFunction(() => document.querySelector('#dice-top-toast-container .dice-toast-item'), null, { timeout: 10000 });
      // let the toast's entrance animation settle (two frames) before measuring its box
      await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
      const t = await page.evaluate(() => { const b = document.querySelector('#dice-top-toast-container .dice-toast-item').getBoundingClientRect(); return { l: b.left, r: b.right, iw: window.innerWidth }; });
      assert(t.l >= 0 && t.r <= t.iw, `toast ${Math.round(t.l)}..${Math.round(t.r)} vs ${t.iw}`);
      await page.evaluate(() => { DnDUI.confirm('Are you sure you want to delete campaign "Smoke"?\n\nThis will permanently delete the campaign.', { title: 'Delete Campaign', tone: 'danger' }); });
      await waitDlg(page);
      const c = await page.evaluate(() => { const b = document.querySelector('#dndui-dialog > div').getBoundingClientRect(); return { l: b.left, r: b.right, iw: window.innerWidth }; });
      assert(c.l >= 0 && c.r <= c.iw, `card ${Math.round(c.l)}..${Math.round(c.r)} vs ${c.iw}`);
      await btn(page, 'Cancel').click();
      return `toast ${Math.round(t.l)}..${Math.round(t.r)}, card ${Math.round(c.l)}..${Math.round(c.r)} of ${t.iw}`;
    });
    await context.close();
  }

  // H6. Hub dice tray: the "Clear History" button opens the in-page danger dialog; Cancel keeps, Clear empties.
  {
    const context = await newContext();
    let nativeDialogs = 0;
    await check('H6. real path: hub Clear History button opens dialog, Cancel keeps history, Clear empties it', async () => {
      const page = await openPage(context, '/hub.html');
      page.on('dialog', d => { nativeDialogs++; d.dismiss().catch(() => {}); });
      await waitHubReady(page);
      await page.evaluate(() => {
        window.diceRollHistory = [{ title: 'Probe', formula: '1d20', breakdown: '[10]', total: 10, timestamp: '00:00', id: 'p1' }];
        renderDiceHistory();
      });
      const clear = page.locator('#hub-inline-dice-panel button[aria-label="Clear roll history"]');
      const box = await clear.boundingBox();
      assert(box && box.width >= 44 && box.height >= 32, 'Clear History hit area ' + JSON.stringify(box));
      await clear.click();
      await waitDlg(page);
      await btn(page, 'Cancel').click();
      await waitDlg(page, false);
      const n = await page.evaluate(() => window.diceRollHistory.length);
      assert(n === 1, 'history length after Cancel ' + n);
      await clear.click();
      await waitDlg(page);
      await btn(page, 'Clear').click();
      await page.waitForFunction(() => window.diceRollHistory.length === 0 && document.getElementById('dice-history-count').textContent === '0 Rolls', null, { timeout: 5000 });
      assert(nativeDialogs === 0, 'native dialog fired ' + nativeDialogs + 'x');
      assertNoErrors(page);
      return `hit area ${Math.round(box.width)}x${Math.round(box.height)}`;
    });
    await context.close();
  }

  // H7. Hub dice tray: the Save Template button saves a formula as a template chip; an empty formula saves nothing.
  {
    const context = await newContext();
    await check('H7. real path: hub Save Template button saves chip; empty formula does not', async () => {
      const page = await openPage(context, '/hub.html');
      await waitHubReady(page);
      const before = await page.evaluate(() => loadFormulaTemplates().length);
      const drawerToggle = page.locator('#hub-formula-drawer-toggle');
      assert(await drawerToggle.getAttribute('aria-expanded') === 'false', 'formula drawer should start collapsed');
      await drawerToggle.click();
      assert(await drawerToggle.getAttribute('aria-expanded') === 'true', 'formula drawer did not expand');
      const save = page.locator('#dice-save-template-btn');
      await page.waitForFunction(() => { const b = document.getElementById('dice-save-template-btn'); return b && b.getBoundingClientRect().width > 0 && b.getAttribute('aria-label') === 'Save current formula as a new template'; }, null, { timeout: 10000 });
      await page.fill('#dice-custom-formula-input', '');
      await save.click();
      await page.waitForFunction(() => document.querySelector('#dice-top-toast-container .dice-toast-item'), null, { timeout: 10000 });
      assert(await page.evaluate(() => loadFormulaTemplates().length) === before, 'empty formula saved a template');
      await page.fill('#dice-custom-formula-input', '2d6+3');
      await save.click();
      await waitDlg(page);
      await page.fill('#dndui-dialog input', 'Smoke Tpl');
      await btn(page, 'Save').click();
      await waitDlg(page, false);
      await page.waitForFunction(() => Array.from(document.querySelectorAll('#dice-custom-templates-container button')).some(b => b.textContent.trim() === 'Smoke Tpl'), null, { timeout: 10000 });
      const after = await page.evaluate(() => loadFormulaTemplates().length);
      assert(after === before + 1, 'template count ' + before + ' -> ' + after);
      // chip click fills the formula input; its x deletes the template
      await page.fill('#dice-custom-formula-input', '');
      const chip = page.locator('#dice-custom-templates-container [data-hub-dice="apply-template"]', { hasText: /^\s*Smoke Tpl\s*$/ });
      await chip.click();
      await page.waitForFunction(() => document.getElementById('dice-custom-formula-input').value === '2d6+3', null, { timeout: 5000 });
      await chip.locator('xpath=..').locator('[data-hub-dice="delete-template"]').click();
      await page.waitForFunction(n => loadFormulaTemplates().length === n && !document.querySelector('#dice-custom-templates-container [title="2d6+3"]'), before, { timeout: 5000 });
      assertNoErrors(page);
      return 'save, fill, delete ok';
    });
    await context.close();
  }

  // K. 3-Format Viewport & Card-Boundary QA Gate (Desktop, Tablet Portrait, Phone)
  {
    const formats = [
      { key: 'K1', label: 'Desktop 1440x900', viewport: { width: 1440, height: 900 }, signedInHero: false },
      { key: 'K2', label: 'Desktop 1280x800', viewport: { width: 1280, height: 800 }, signedInHero: false },
      { key: 'K3', label: 'Tablet Portrait 768x1024', viewport: { width: 768, height: 1024 }, signedInHero: true },
      { key: 'K4', label: 'Tablet Portrait 720x960', viewport: { width: 720, height: 960 }, signedInHero: true },
      { key: 'K5', label: 'Phone 375x812', viewport: { width: 375, height: 812 }, signedInHero: false }
    ];

    for (const fmt of formats) {
      await check(`${fmt.key}a. ${fmt.label}: index.html all tabs viewport & .bg-dndCard containment`, async () => {
        const page = await newSheetPage({ viewport: fmt.viewport });
        try {
          await loadFixture(page, FIXTURE_03);
          let savedHero = null;
          if (fmt.signedInHero) {
            savedHero = await page.evaluate(() => {
              const slot = document.getElementById('user-profile-slot');
              const cls = document.getElementById('char-classes-display');
              const prev = { slotHtml: slot ? slot.innerHTML : null, clsText: cls ? cls.textContent : null };
              if (slot) {
                slot.innerHTML =
                  '<div class="w-full h-9 flex items-center justify-between gap-1.5 bg-slate-900/90 border border-slate-700/80 px-2.5 rounded-xl shadow-md">' +
                    '<div class="flex items-center gap-2 min-w-0">' +
                      '<div class="w-6 h-6 rounded-full bg-indigo-600 flex items-center justify-center text-xs font-bold text-white shrink-0">M</div>' +
                      '<span class="text-xs font-semibold text-white max-w-[105px] truncate" title="murat@example.com">murat aydemir</span>' +
                    '</div>' +
                    '<button type="button" data-action="auth:sign-out" class="px-2 py-0.5 rounded-lg bg-slate-800 hover:bg-rose-950 text-slate-300 hover:text-rose-200 border border-slate-700 hover:border-rose-700 text-[10px] font-bold transition flex items-center gap-1 cursor-pointer shrink-0" title="Sign Out">' +
                      '<span>🚪</span><span>Sign Out</span>' +
                    '</button>' +
                  '</div>';
              }
              if (cls) {
                cls.textContent = 'Warblade 5 / Rogue (Adventurer Variant) 2 / Bloodstorm Blade 10';
              }
              return prev;
            });
          }
          const ids = await tabIds(page);
          let totalCards = 0;
          try {
            for (const id of ids) {
              await page.evaluate(i => switchTab(i), id);
              const r = await assertNoViewportOrCardOverflow(page, `${fmt.label} [${id}]`);
              totalCards += r.visibleCards;
              if (id === 'tab-dice') {
                await page.evaluate(() => {
                  if (document.documentElement.dataset.calmDiceOpen === '1' && window.Actions?.invoke) {
                    window.Actions.invoke('calm:drawer-close');
                  }
                });
              }
            }
          } finally {
            if (savedHero) {
              await page.evaluate(prev => {
                const slot = document.getElementById('user-profile-slot');
                const cls = document.getElementById('char-classes-display');
                if (slot && prev.slotHtml !== null) slot.innerHTML = prev.slotHtml;
                if (cls && prev.clsText !== null) cls.textContent = prev.clsText;
              }, savedHero);
            }
          }
          assertNoErrors(page);
          return `${ids.length} tabs, ${totalCards} card checks`;
        } finally {
          await closeSheet(page);
        }
      });

      await check(`${fmt.key}b. ${fmt.label}: hub.html & forge_sandbox.html?embed=1 viewport & card containment`, async () => {
        const context = await newContext({ viewport: fmt.viewport });
        try {
          const hubPage = await openPage(context, '/hub.html');
          await waitHubReady(hubPage);
          const hubRes = await assertNoViewportOrCardOverflow(hubPage, `${fmt.label} [hub.html]`);
          assertNoErrors(hubPage);

          const sbPage = await openPage(context, '/forge_sandbox.html?embed=1');
          await waitSandboxReady(sbPage);
          const sbRes = await assertNoViewportOrCardOverflow(sbPage, `${fmt.label} [forge_sandbox.html?embed=1]`);
          assertNoErrors(sbPage);

          return `hub(${hubRes.visibleCards} cards, ${hubRes.sw}<=${hubRes.iw}) + sandbox(${sbRes.sw}<=${sbRes.iw})`;
        } finally {
          await context.close();
        }
      });
    }
  }

  // ---- L. Sprint E E2E (Wild Shape + Meld Gate, Unified Companions, Rider Pills, Rule Crafter recipient)
  {
    await check('L1. Sprint E1: Druid Wild Shape (Bear, Brown), Meld Gate, Wilding Clasp & Revert', async () => {
      const page = await newSheetPage({ viewport: { width: 1440, height: 900 } });
      try {
        const pre = await page.evaluate(async () => {
          await SrdCompendium.ensureTypesLoaded(['Class', 'ClassAbility', 'Race', 'Equipment', 'Feat', 'Monster']);
          const doc = {
            schemaVersion: 3, id: 'smoke-druid-8', name: 'Sylvan Smoke Druid', race: 'Human', size: 'Medium',
            alignment: 'Neutral Good', level: 8, baseSpeed: 30,
            baseAbilities: { str: 10, dex: 12, con: 14, int: 10, wis: 18, cha: 10 },
            abilities: { str: 10, dex: 12, con: 14, int: 10, wis: 18, cha: 10 },
            classLevels: { druid: 8 },
            levelProgression: Array.from({ length: 8 }, (_, i) => ({
              level: i + 1, classId: 'cls-druid', className: 'Druid', hpRoll: i === 0 ? 8 : 5, active: true
            })),
            feats: [{ id: 'feat-natural-spell', name: 'Natural Spell' }],
            specialAbilities: [],
            hp: { current: 59, max: 59, temp: 0, nonlethal: 0 },
            bodySlots: {
              armor: {
                id: 'smoke-wild-hide', name: '+1 Wild Hide Armor', type: 'Armor', category: 'Medium',
                armorBonus: 3, enhancementBonus: 1, maxDex: 4, acp: -3, spellFailure: 20,
                enhancements: [{ id: 'enh-wild', name: 'Wild' }], equipped: true, schemaVersion: 3,
                armor: { armorType: 'Medium', armorBonus: 3, enhancementBonus: 1, maxDex: 4, armorCheckPenalty: -3, arcaneSpellFailure: 20 },
                effects: []
              },
              neck: {
                id: 'smoke-amulet-health', name: 'Amulet of Health +2', type: 'Wondrous Item', slot: 'neck',
                equipped: true, schemaVersion: 3,
                effects: [{ type: 'stat', targets: ['ability.con'], mode: 'flat', value: 2, btype: 'Enhancement', source: 'Amulet of Health +2' }]
              },
              shoulders: {
                id: 'smoke-cloak-res', name: 'Cloak of Resistance +1', type: 'Wondrous Item', slot: 'shoulders',
                equipped: true, schemaVersion: 3,
                effects: [{ type: 'stat', targets: ['save.all'], mode: 'flat', value: 1, btype: 'Resistance', source: 'Cloak of Resistance +1' }]
              }
            },
            weapons: [], gearPool: [], consumables: [], buffs: [], skills: [], customDb: [], customEntries: {}, companions: []
          };
          CharStore.replaceDoc(doc);
          window.character = CharStore.getDoc();
          try { character = CharStore.getDoc(); } catch (e) {}
          switchTab('tab-combat');
          renderAll();
          const s = CharStore.getSheet();
          return {
            hasRuleset: Boolean(window.DnD35Ruleset && typeof window.DnD35Ruleset.getWildShapeProfile === 'function'),
            maxHp: s.hp.max, str: s.abilities.str, eligible: s.activeForm?.eligible,
            maxHd: s.activeForm?.maxHd, allowedSizes: s.activeForm?.allowedSizes
          };
        });
        assert(pre.hasRuleset, 'rulesets/dnd35.js must be loaded on index.html');
        assert(pre.eligible && pre.maxHd === 8 && (pre.allowedSizes || []).includes('Large'), 'Druid 8 must unlock Large Wild Shape: ' + JSON.stringify(pre));

        await page.waitForSelector('#calm-play-root [data-action="combat:open-wild-shape-modal"], #cockpit-wild-shape-bar [data-action="combat:open-wild-shape-modal"]', { timeout: 5000 });
        await page.locator('#calm-play-root [data-action="combat:open-wild-shape-modal"], #cockpit-wild-shape-bar [data-action="combat:open-wild-shape-modal"]').first().click();
        await page.waitForSelector('#calm-ws-search', { timeout: 5000 });
        await page.fill('#calm-ws-search', 'Brown Bear');
        await page.waitForFunction(() => /Bear, Brown/i.test(document.getElementById('calm-modal-wild-shape')?.textContent || ''), null, { timeout: 5000 });
        await page.locator('#calm-modal-wild-shape [data-action="calm-ws:assume"]').first().click();
        await page.waitForTimeout(150);

        const during = await page.evaluate(() => {
          const s = CharStore.getSheet();
          return {
            active: !!s.activeForm?.active, name: s.activeForm?.name, size: s.activeForm?.size,
            str: s.abilities.str, dex: s.abilities.dex, con: s.abilities.con, maxHp: s.hp.max,
            natAtks: document.querySelectorAll('#calm-play-root [data-action="combat:roll-form-attack"], #cockpit-wild-shape-bar [data-action="combat:roll-form-attack"]').length
          };
        });
        assert(during.active && during.str === 27 && during.dex === 13 && during.con === 19 && during.size === 'Large', 'Wild Shape stats mismatch: ' + JSON.stringify(during));
        assert(during.maxHp === pre.maxHp - 8, `Expected melded Amulet HP ${pre.maxHp - 8}, got ${during.maxHp}`);
        assert(during.natAtks >= 2, `Expected >=2 natural attack buttons, got ${during.natAtks}`);
        await page.locator('#calm-play-root [data-action="combat:roll-form-attack"], #cockpit-wild-shape-bar [data-action="combat:roll-form-attack"]').first().click();

        await page.evaluate(() => switchTab('tab-inventory'));
        await page.waitForTimeout(150);
        const inv = await page.evaluate(() => {
          const t = (document.getElementById('calm-gear-root')?.textContent || document.getElementById('tab-inventory')?.textContent || '');
          return { melded: /MELDED/i.test(t), wildAc: /WILD AC/i.test(t) };
        });
        assert(inv.melded && inv.wildAc, 'Expected MELDED and WILD AC badges in Inventory');
        await page.locator('#calm-gear-root [data-action="gear:slot-more"][data-slot-key="neck"]').first().click();
        await page.waitForSelector('[data-action="inventory:toggle-wilding-clasp"][data-slot-key="neck"]', { timeout: 5000 });
        await page.click('[data-action="inventory:toggle-wilding-clasp"][data-slot-key="neck"]');
        await page.waitForTimeout(150);
        const hpClasp = await page.evaluate(() => CharStore.getSheet().hp.max);
        assert(hpClasp === pre.maxHp, `Expected Wilding Clasp to restore HP ${pre.maxHp}, got ${hpClasp}`);

        await page.evaluate(() => switchTab('tab-combat'));
        await page.waitForTimeout(100);
        await page.locator('#calm-play-root [data-action="combat:revert-wild-shape"], [data-action="combat:revert-wild-shape"]').first().click();
        await page.waitForTimeout(150);
        const after = await page.evaluate(() => ({ active: !!CharStore.getSheet().activeForm?.active, str: CharStore.getSheet().abilities.str, size: CharStore.getDoc().size }));
        assert(!after.active && after.str === pre.str && after.size === 'Medium', 'Revert failed: ' + JSON.stringify(after));
        assertNoErrors(page);
        return `Bear, Brown 27/13/19 Large, HP ${pre.maxHp}->${during.maxHp}->${hpClasp}, ${during.natAtks} nat-atks, revert clean`;
      } finally {
        await closeSheet(page);
      }
    });

    await check('L2. Sprint E1: Unified Companions (doc.companions[] multi-entity & Toad +3 HP)', async () => {
      const page = await newSheetPage({ viewport: { width: 1440, height: 900 } });
      try {
        const res = await page.evaluate(async () => {
          await SrdCompendium.ensureTypesLoaded(['Class', 'ClassAbility', 'Race', 'Feat', 'Monster']);
          const doc = {
            schemaVersion: 3, id: 'smoke-comp', name: 'Companion Smoke', race: 'Human', size: 'Medium',
            level: 2, baseSpeed: 30,
            baseAbilities: { str: 10, dex: 12, con: 12, int: 16, wis: 16, cha: 10 },
            abilities: { str: 10, dex: 12, con: 12, int: 16, wis: 16, cha: 10 },
            classLevels: { druid: 1, wizard: 1 },
            levelProgression: [
              { level: 1, classId: 'cls-druid', className: 'Druid', hpRoll: 8, active: true },
              { level: 2, classId: 'cls-wizard', className: 'Wizard', hpRoll: 4, active: true }
            ],
            feats: [], specialAbilities: [], hp: { current: 14, max: 14, temp: 0, nonlethal: 0 },
            bodySlots: {}, weapons: [], gearPool: [], consumables: [], buffs: [], skills: [], customDb: [], customEntries: {}, companions: []
          };
          CharStore.replaceDoc(doc);
          window.character = CharStore.getDoc();
          try { character = CharStore.getDoc(); } catch (e) {}
          const hpBefore = CharStore.getSheet().hp.max;
          const wolf = SrdCompendium.getById('mst-wolf') || SrdCompendium.getByType('Monster').find(m => /^Wolf$/i.test(m.name));
          const toad = SrdCompendium.getById('mst-toad') || SrdCompendium.getByType('Monster').find(m => /^Toad$/i.test(m.name));
          CharStore.dispatch({ type: 'companion/bind', payload: { entityKind: 'animal_companion', baseMonsterId: wolf.id, name: 'Fang', isNew: true }, meta: { label: 'Bind Wolf' } });
          CharStore.dispatch({ type: 'companion/bind', payload: { entityKind: 'familiar', baseMonsterId: toad.id, name: 'Wart', isNew: true }, meta: { label: 'Bind Toad' } });
          switchTab('tab-combat');
          renderAll();
          return {
            count: (CharStore.getDoc().companions || []).length,
            hpBefore,
            hpAfter: CharStore.getSheet().hp.max
          };
        });
        await page.waitForTimeout(80);
        const compToggle = page.locator('[data-action="play:toggle-drawer"][data-drawer="companion"]').first();
        if (await compToggle.isVisible().catch(() => false)) {
          const expanded = await compToggle.getAttribute('aria-expanded');
          if (expanded !== 'true') {
            await compToggle.click();
            await page.waitForTimeout(60);
          }
        }
        const pills = await page.locator('[data-action="combat:select-companion"]').count();
        assert(res.count === 2 && pills >= 2 && res.hpAfter === res.hpBefore + 3, 'Companion mismatch: ' + JSON.stringify({ ...res, pills }));
        await page.locator('[data-action="combat:select-companion"]').nth(1).click();
        assertNoErrors(page);
        return `2 entities, ${pills} pills, Toad +3 HP (${res.hpBefore}->${res.hpAfter})`;
      } finally {
        await closeSheet(page);
      }
    });

    await check('L3. Sprint E3/E3c: Combat situational weapon rider pills & toggle', async () => {
      const page = await newSheetPage({ viewport: { width: 1440, height: 900 } });
      try {
        await page.evaluate(async () => {
          await SrdCompendium.ensureTypesLoaded(['Class', 'ClassAbility', 'Race', 'Equipment']);
          const wep = {
            id: 'smoke-sword-rider', name: '+1 Flaming Bane (Undead) Longsword', type: 'Weapon',
            category: 'Martial', handedness: 'One-Handed', grip: '1-Hand', dice: '1d8', crit: '19-20/x2',
            critMin: 19, critMult: 2, dmgType: 'Slashing', enhancementBonus: 1, equipped: true, _statsHydrated: true, schemaVersion: 3,
            weapon: { category: 'Martial', handedness: 'One-Handed', damageDice: '1d8', dmgType: 'Slashing', baseCritRange: 19, critMultiplier: 2, enhancementBonus: 1 },
            effects: [
              { id: 'ef-flaming', type: 'roll', kind: 'Damage', dice: '1d6', dmgType: 'Fire', source: 'Flaming', multiplyOnCrit: false },
              {
                id: 'ef-bane-when', type: 'when', flow: 'while',
                branches: [{
                  id: 'br-bane', condKind: 'situational', condText: 'vs. Undead',
                  effects: [
                    { id: 'ef-bane-dmg', type: 'roll', kind: 'Damage', dice: '2d6', dmgType: 'Untyped', source: 'Bane', multiplyOnCrit: false },
                    { id: 'ef-bane-burst', type: 'roll', kind: 'Damage', dice: '1d10', dmgType: 'Fire', source: 'Undead Burst', crit: 'onCritOnly' }
                  ]
                }]
              }
            ]
          };
          const doc = {
            schemaVersion: 3, id: 'smoke-rider', name: 'Rider Smoke', race: 'Human', size: 'Medium',
            level: 5, baseSpeed: 30,
            baseAbilities: { str: 16, dex: 16, con: 12, int: 12, wis: 10, cha: 10 },
            abilities: { str: 16, dex: 16, con: 12, int: 12, wis: 10, cha: 10 },
            classLevels: { rogue: 3, assassin: 2 },
            levelProgression: [
              { level: 1, classId: 'cls-rogue', className: 'Rogue', hpRoll: 6, active: true },
              { level: 2, classId: 'cls-rogue', className: 'Rogue', hpRoll: 4, active: true },
              { level: 3, classId: 'cls-rogue', className: 'Rogue', hpRoll: 4, active: true },
              { level: 4, classId: 'cls-assassin', className: 'Assassin', hpRoll: 4, active: true },
              { level: 5, classId: 'cls-assassin', className: 'Assassin', hpRoll: 4, active: true }
            ],
            feats: [], specialAbilities: [], hp: { current: 27, max: 27, temp: 0, nonlethal: 0 },
            bodySlots: { mainHand: wep }, weapons: [wep],
            gearPool: [], consumables: [], buffs: [], skills: [], customDb: [], customEntries: {}, companions: []
          };
          CharStore.replaceDoc(doc);
          window.character = CharStore.getDoc();
          try { character = CharStore.getDoc(); } catch (e) {}
          switchTab('tab-combat');
          renderAll();
        });
        await page.waitForSelector('[data-action="combat:toggle-situational-rider"]', { timeout: 5000 });
        const count = await page.locator('[data-action="combat:toggle-situational-rider"]').count();
        assert(count >= 2, `Expected >=2 rider pills, got ${count}`);
        await page.locator('[data-action="combat:toggle-situational-rider"]').first().click();
        await page.waitForTimeout(100);
        const isOn = await page.evaluate(() => {
          const btnEl = document.querySelector('[data-action="combat:toggle-situational-rider"]');
          return Boolean(btnEl && (btnEl.className.includes('bg-amber-500') || btnEl.classList.contains('active') || btnEl.getAttribute('aria-pressed') === 'true'));
        });
        assert(isOn === true, 'Expected rider pill to toggle active');
        assertNoErrors(page);
        return `${count} rider pills rendered & toggled active`;
      } finally {
        await closeSheet(page);
      }
    });

    await check('L4. Sprint E3b: Rule Crafter recipient selector (forge_sandbox.html)', async () => {
      const context = await newContext({ viewport: { width: 1440, height: 900 } });
      try {
        const page = await openPage(context, '/forge_sandbox.html');
        await waitSandboxReady(page);
        await page.locator('button', { hasText: /Stat Mod/i }).first().click();
        await page.waitForTimeout(150);
        const out = await page.evaluate(() => {
          const sel = Array.from(document.querySelectorAll('select')).find(s =>
            Array.from(s.options).some(o => o.value === 'allies') && Array.from(s.options).some(o => o.value === 'self')
          );
          if (!sel) return { found: false };
          sel.value = 'allies';
          sel.dispatchEvent(new Event('change', { bubbles: true }));
          return { found: true, val: sel.value };
        });
        assert(out.found && out.val === 'allies', 'Recipient selector check failed: ' + JSON.stringify(out));
        assertNoErrors(page);
        return 'recipient selector updated to allies';
      } finally {
        await context.close();
      }
    });

    await check('L5. Sprint E6: Combat Timers, Morning Routine (Long Rest), Spell Matrix Sequence & Contingency', async () => {
      const page = await newSheetPage({ viewport: { width: 1440, height: 900 } });
      try {
        await page.evaluate(async () => {
          await SrdCompendium.ensureTypesLoaded(['Class', 'Spell']);
          const doc = {
            schemaVersion: 3, id: 'smoke-e6', name: 'E6 Archmage', race: 'Human', size: 'Medium',
            level: 14, baseSpeed: 30,
            baseAbilities: { str: 10, dex: 14, con: 14, int: 20, wis: 12, cha: 10 },
            abilities: { str: 10, dex: 14, con: 14, int: 20, wis: 12, cha: 10 },
            classLevels: { wizard: 14 },
            levelProgression: Array.from({ length: 14 }, (_, i) => ({
              level: i + 1, classId: 'cls-wizard', className: 'Wizard', hpRoll: 4, active: true
            })),
            feats: [], specialAbilities: [],
            hp: { current: 84, max: 84, temp: 0, nonlethal: 0 },
            tactical: { round: 1 }, encounterRound: 1,
            spellcasting: {
              slots: Array.from({ length: 10 }, (_, l) => ({ level: l, daily: 4, used: 0 })),
              preparedSlots: Array.from({ length: 10 }, (_, l) => ({ level: l, daily: 4, used: 0 })),
              divineSlots: [],
              preparedSpells: [
                { id: 'spl-primal-senses', name: 'Primal Senses', level: 4, school: 'Transmutation', cast: false },
                { id: 'spl-contingency', name: 'Contingency', level: 6, school: 'Evocation', cast: false },
                { id: 'spl-spell-matrix', name: 'Spell Matrix', level: 7, school: 'Transmutation', cast: false }
              ],
              divineSpells: [], spellsKnown: []
            },
            bodySlots: {}, weapons: [], gearPool: [], consumables: [], buffs: [], skills: [], customDb: [], customEntries: {}, companions: []
          };
          CharStore.replaceDoc(doc);
          window.character = CharStore.getDoc();
          try { character = CharStore.getDoc(); } catch (e) {}
          switchTab('tab-combat');
          renderAll();
        });

        // 1. E6.1 Combat Timers + Unified Next Round
        const openTimerModal = async () => {
          const direct = page.locator('[data-action="e6:open-timer-modal"]:visible').first();
          if (await direct.count() > 0) {
            await direct.click();
          } else {
            await page.locator('.calm-round-btn:visible').first().click();
            await page.waitForSelector('[data-action="e6:open-timer-modal"]', { timeout: 5000 });
            await page.locator('[data-action="e6:open-timer-modal"]:visible').first().click();
          }
          await page.waitForSelector('#modal-e6-timer-form', { timeout: 5000 });
        };

        await openTimerModal();
        await page.fill('#modal-e6-timer-form input[name="name"]', 'Acid Burn');
        await page.selectOption('#modal-e6-timer-form select[name="kind"]', 'periodic');
        await page.selectOption('#modal-e6-timer-form select[name="hpEffect"]', 'damage');
        await page.fill('#modal-e6-timer-form input[name="durationRounds"]', '3');
        await page.fill('#modal-e6-timer-form input[name="formula"]', '4');
        await page.click('#modal-e6-timer-form button[type="submit"]');

        await openTimerModal();
        await page.fill('#modal-e6-timer-form input[name="name"]', 'Delayed Blast Fireball');
        await page.selectOption('#modal-e6-timer-form select[name="kind"]', 'delayed');
        await page.fill('#modal-e6-timer-form input[name="durationRounds"]', '2');
        await page.fill('#modal-e6-timer-form input[name="formula"]', '10d6');
        await page.click('#modal-e6-timer-form button[type="submit"]');
        await page.waitForTimeout(100);

        await page.locator('[data-action="play:next-round"]:visible, [data-action="combat:next-round"]:visible').first().click();
        await page.waitForTimeout(100);
        await page.locator('[data-action="play:next-round"]:visible, [data-action="combat:next-round"]:visible').first().click();
        await page.waitForTimeout(100);
        const afterRounds = await page.evaluate(() => ({
          round: CharStore.getDoc().tactical.round,
          hp: CharStore.getDoc().hp.current,
          timers: (CharStore.getDoc().combatTimers || []).map(t => t.name)
        }));
        assert(afterRounds.round === 3 && afterRounds.hp === 76, 'Expected Round 3 & HP 76 (84 - 4 - 4): ' + JSON.stringify(afterRounds));
        assert(!afterRounds.timers.includes('Delayed Blast Fireball'), 'Delayed Blast Fireball should detonate on Round 3');

        // Verify hardcoded Routine / Matrix / Contingency buttons are removed from Activated Abilities toolbar
        const toolbarCounts = await page.evaluate(() => ({
          timer: document.querySelectorAll('[data-action="e6:open-timer-modal"]').length,
          routine: document.querySelectorAll('[data-action="e6:open-routine-modal"]').length,
          matrix: document.querySelectorAll('[data-action="e6:open-matrix-modal"]').length,
          contingency: document.querySelectorAll('[data-action="e6:open-contingency-modal"]').length
        }));
        assert(toolbarCounts.timer >= 1 && toolbarCounts.routine === 0 && toolbarCounts.matrix === 0 && toolbarCounts.contingency === 0,
          'Expected only Timer on E6 quick toolbar: ' + JSON.stringify(toolbarCounts));

        // 2. E6.1 Morning Routine via Spell Row "..." Menu (After Long Rest)
        await page.evaluate(() => { switchTab('tab-spells'); renderAll(); });
        await page.waitForSelector('#calm-prep-root [data-action="prep:row-more"][data-idx="0"]', { timeout: 5000 });
        await page.click('#calm-prep-root [data-action="prep:row-more"][data-idx="0"]');
        await page.waitForSelector('[data-action="prep:toggle-routine"]', { timeout: 5000 });
        await page.click('[data-action="prep:toggle-routine"]');
        await page.waitForSelector('#modal-e6-routine-form', { timeout: 5000 });
        await page.selectOption('#modal-e6-routine-form select[name="discipline"]', 'noSlot');
        await page.click('#modal-e6-routine-form button[type="submit"]');
        await page.waitForTimeout(100);
        await page.evaluate(() => executeLongRest(true));
        await page.waitForTimeout(150);
        const afterLR = await page.evaluate(() => ({
          hp: CharStore.getDoc().hp.current,
          maxHp: CharStore.getDoc().hp.max,
          hasPrimal: (CharStore.getDoc().buffs || []).some(b => b && b.active && /primal senses/i.test(b.name || ''))
        }));
        assert(afterLR.hp === afterLR.maxHp && afterLR.hasPrimal, 'Morning Routine should cast Primal Senses on Long Rest: ' + JSON.stringify(afterLR));

        // 3. E6.2 Spell Matrix cast directly from Spells tab + Backlash Lock + 2-Spell Swift Sequence
        await page.evaluate(() => { switchTab('tab-spells'); renderAll(); });
        await page.waitForSelector('#calm-prep-root .calm-play-row[data-discipline="prepared"][data-idx="2"] [data-action="play:cast-spell"]', { timeout: 5000 });
        await page.click('#calm-prep-root .calm-play-row[data-discipline="prepared"][data-idx="2"] [data-action="play:cast-spell"]');
        await page.waitForSelector('#modal-e6-matrix-form', { timeout: 5000 });
        await page.click('#modal-e6-matrix-form button[type="submit"]');
        await page.evaluate(() => { switchTab('tab-combat'); renderAll(); });
        await page.waitForSelector('[data-action="e6:open-load-matrix-modal"]', { timeout: 5000 });
        const matOpen = await page.evaluate(() => ({
          locked: CharStore.getDoc().spellcasting.matrix?.lockedDamage || 0,
          hp: CharStore.getDoc().hp.current,
          maxHp: CharStore.getDoc().hp.max
        }));
        assert(matOpen.locked >= 2 && matOpen.locked <= 12 && matOpen.hp === matOpen.maxHp - matOpen.locked, 'Matrix backlash lock mismatch: ' + JSON.stringify(matOpen));

        await page.click('[data-action="e6:open-load-matrix-modal"]');
        await page.waitForSelector('#modal-e6-load-matrix-form', { timeout: 5000 });
        await page.fill('#modal-e6-load-matrix-form input[name="spellName"]', 'Shield');
        await page.selectOption('#modal-e6-load-matrix-form select[name="discipline"]', 'noSlot');
        await page.click('#modal-e6-load-matrix-form button[type="submit"]');

        await page.click('[data-action="e6:open-load-matrix-modal"]');
        await page.waitForSelector('#modal-e6-load-matrix-form', { timeout: 5000 });
        await page.fill('#modal-e6-load-matrix-form input[name="spellName"]', 'Magic Missile');
        await page.selectOption('#modal-e6-load-matrix-form select[name="discipline"]', 'noSlot');
        await page.click('#modal-e6-load-matrix-form button[type="submit"]');
        await page.waitForTimeout(100);

        const seqBtns = page.locator('[data-action="e6:toggle-matrix-seq"]');
        await seqBtns.nth(0).click();
        await page.waitForTimeout(80);
        await seqBtns.nth(1).click();
        await page.waitForSelector('[data-action="e6:release-matrix-seq"]', { timeout: 5000 });
        await page.click('[data-action="e6:release-matrix-seq"]');
        await page.waitForTimeout(150);
        const afterSeq = await page.evaluate(() => ({
          matrix: CharStore.getDoc().spellcasting.matrix,
          swiftSpent: CharStore.getDoc().tactical.spentActions.swift
        }));
        assert(!afterSeq.matrix && afterSeq.swiftSpent === true, 'Sequence should spend Swift Action and close matrix: ' + JSON.stringify(afterSeq));

        // 4. E6.3 Contingency cast directly from Spells tab + No-Action Trigger
        await page.evaluate(() => { switchTab('tab-spells'); renderAll(); });
        await page.waitForSelector('#calm-prep-root .calm-play-row[data-discipline="prepared"][data-idx="1"] [data-action="play:cast-spell"]', { timeout: 5000 });
        await page.click('#calm-prep-root .calm-play-row[data-discipline="prepared"][data-idx="1"] [data-action="play:cast-spell"]');
        await page.waitForSelector('#modal-e6-contingency-form', { timeout: 5000 });
        await page.fill('#modal-e6-contingency-form input[name="triggerText"]', 'If below 25% HP');
        await page.fill('#modal-e6-contingency-form input[name="spellName"]', 'Dimension Door');
        await page.click('#modal-e6-contingency-form button[type="submit"]');
        await page.evaluate(() => { switchTab('tab-combat'); renderAll(); });
        await page.waitForSelector('[data-action="e6:trigger-contingency"]', { timeout: 5000 });
        await page.click('[data-action="e6:trigger-contingency"]');
        await page.waitForTimeout(100);
        const afterCtg = await page.evaluate(() => ({
          remaining: (CharStore.getDoc().spellcasting.contingencies || []).length,
          overflow: document.documentElement.scrollWidth > window.innerWidth
        }));
        assert(afterCtg.remaining === 0 && !afterCtg.overflow, 'Contingency trigger / overflow check failed: ' + JSON.stringify(afterCtg));
        assertNoErrors(page);
        return `Timers Rd3 HP 84->76, Morning Routine Primal Senses OK, Matrix -${matOpen.locked} HP lock + 2-spell Swift Seq OK, Contingency Trigger OK`;
      } finally {
        await closeSheet(page);
      }
    });

    await check('L6. Sprint E4.4 + E4.5b: Corner Assistant Memory Drawer, /remember, Hub Page Detection, ?embed=1 Skip & 375px Mobile', async () => {
      const page = await newSheetPage({ viewport: { width: 1440, height: 900 } });
      try {
        await page.waitForSelector('#rm-assist-fab', { timeout: 6000 });
        await page.waitForTimeout(550);
        if (!(await page.locator('#rm-assist-expand').isVisible().catch(() => false))) {
          await page.click('#rm-assist-fab');
          await page.waitForSelector('#rm-assist-expand', { timeout: 4000 });
        }
        await page.click('#rm-assist-expand');
        await page.waitForSelector('#rm-assist-memory', { timeout: 4000 });

        // 1. Save a pinned house_rule via /remember and verify Memory Drawer + Clear isolation
        await page.fill('#rm-assist-input', '/remember house_rule: Flanking gives +4');
        await page.click('#rm-assist-send');
        await page.click('#rm-assist-memory');
        await page.waitForSelector('#rm-assist-memory-drawer:not(.is-hidden)', { timeout: 4000 });
        await page.waitForFunction(() => {
          const t = document.getElementById('rm-assist-memory-drawer')?.textContent || '';
          return t.includes('Flanking gives +4') && t.includes('pinned');
        }, { timeout: 4000 });

        // Escape closes memory drawer first without closing the panel
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => {
          return document.getElementById('rm-assist-memory-drawer')?.classList.contains('is-hidden') &&
            !document.getElementById('rm-assist-panel')?.classList.contains('is-hidden');
        }, { timeout: 3000 });

        // Clear chat empties chat messages while keeping memory intact
        await page.click('#rm-assist-clear');
        await page.waitForFunction(() => {
          const logText = document.getElementById('rm-assist-log')?.textContent || '';
          return !logText.includes('Flanking gives +4') && window.AiAssistant.getActivePreferences().length >= 1;
        }, { timeout: 3000 });

        // 1b. Verify live 0-token Compendium RAG against REAL window.SrdCompendium
        const ragHits = await page.evaluate(async () => {
          const ch = window.CharStore?.getDoc?.() || window.character;
          const prof = window.AiAssistant.getActiveProfile();
          return await window.AiAssistant.retrieveCompendiumGrounding("maze'den nasıl kurtulurum?", ch, prof);
        });
        assert(Array.isArray(ragHits) && ragHits.some(h => h.name === 'Maze' && h.excerpt && /Intelligence check/i.test(h.excerpt)),
          'Live Chromium Compendium RAG must resolve "maze\'den" -> Maze excerpt: ' + JSON.stringify(ragHits));

        // 2. Verify ?embed=1 skips mounting assistant
        const embedCtx = await newContext({ viewport: { width: 1280, height: 800 } });
        try {
          const embedPage = await openPage(embedCtx, '/forge_sandbox.html?embed=1');
          await embedPage.waitForTimeout(250);
          const hasFabInEmbed = await embedPage.evaluate(() => !!document.getElementById('rm-assist-fab'));
          assert(!hasFabInEmbed, '?embed=1 must not mount #rm-assist-fab');
        } finally {
          await embedCtx.close();
        }

        // 3. Verify Hub page detection
        const hubCtx = await newContext({ viewport: { width: 1280, height: 800 } });
        try {
          const hubPage = await openPage(hubCtx, '/hub.html');
          await hubPage.waitForSelector('#rm-assist-fab', { timeout: 6000 });
          const hubType = await hubPage.evaluate(() => window.AiAssistant.getLivePageContext().page);
          assert(hubType === 'hub', 'Hub page should detect page==="hub", got: ' + hubType);
        } finally {
          await hubCtx.close();
        }

        // 4. Verify 375px mobile has 0px horizontal overflow with assistant open
        await page.setViewportSize({ width: 375, height: 812 });
        await page.waitForTimeout(120);
        const mobOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
        assert(!mobOverflow, '375px mobile with assistant open must have 0px overflow');
        assertNoErrors(page);
        return 'Memory drawer + pinned house_rule + Clear isolation + live SRD RAG (Maze) + Esc priority + ?embed=1 skip + Hub detection + 375px 0px overflow OK';
      } finally {
        await closeSheet(page);
      }
    });
  }

  await browser.close();
  server.close();

  const pass = results.filter(r => r.status === 'PASS').length;
  const known = results.filter(r => r.status === 'KNOWN_FAIL').length;
  const fail = results.filter(r => r.status === 'FAIL').length;
  console.log(`(ignored external network failures: ${ignoredNet}; execution-context retries: ${ctxRetries})`);
  console.log(`UI SMOKE: ${pass}/${results.length} passed, ${known} known failures`);
  if (fail > 0) annotate('UI smoke', `${fail} check(s) failed: ` + results.filter(r => r.status === 'FAIL').map(r => r.name).join(' | '));
  process.exit(fail > 0 ? 1 : 0);
}

main().catch(e => { console.error('UI SMOKE crashed:', e); const note = navNote(openPages[openPages.length - 1]); console.error('last page' + note); annotate('UI smoke crashed', String((e && e.message) || e) + note); process.exit(1); });
