// audit.mjs — автоматический аудит дней по правилам ux-check / ui-polish / viewports.
// node tools/audit.mjs <url> [<url> ...]   (страницы урока; сервер serve.mjs должен работать)
// Для каждой страницы и ширины 375/1280: каждая вкладка — прокрутка вбок, зоны нажатия, контраст,
// доступные имена, заголовки; плюс ошибки консоли, глубокая ссылка #вкладка и кнопка «Назад».
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const urls = process.argv.slice(2);
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const port = 9800 + Math.floor(Math.random() * 150);
const prof = join(tmpdir(), 'alterna-audit-' + port);
mkdirSync(prof, { recursive: true });
const proc = spawn(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let ws, id = 0;
const pending = new Map(), events = [];
const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result?.value;

// выполняется в странице: проверки текущей вкладки
const CHECK = String.raw`(async () => {
  const cv = document.createElement('canvas'); cv.width = cv.height = 1; const cx = cv.getContext('2d', { willReadFrequently: true });
  const rgba = (c) => { cx.clearRect(0, 0, 1, 1); cx.fillStyle = '#000'; cx.fillStyle = c; cx.fillRect(0, 0, 1, 1); const d = cx.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const over = (top, bot) => [0, 1, 2].map((i) => top[i] * top[3] + bot[i] * (1 - top[3]));
  const bg = (el) => { const stack = []; for (let e = el; e; e = e.parentElement) { const c = rgba(getComputedStyle(e).backgroundColor); if (c[3] > 0) stack.push(c); if (c[3] >= 1) break; } let b = [255, 255, 255]; for (const c of stack.reverse()) b = over(c, b); return b; };
  const L = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const ratio = (a, b) => { const x = L(a), y = L(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const vis = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05; };
  const panel = document.querySelector('.lx-panel.is-active') || document.querySelector('main');
  const scope = [panel, document.querySelector('.lx-tabs'), document.querySelector('.lx-hero'), document.querySelector('.lx-app')].filter(Boolean);
  const out = { small: [], tiny: [], contrast: [], noname: [], upper: [] };
  const seen = new Set();
  for (const root of scope) {
    for (const e of root.querySelectorAll('button, a[href], input, [role=button], [tabindex="0"], summary, label.lx-switch')) {
      if (!vis(e) || seen.has(e)) continue; seen.add(e);
      const r = e.getBoundingClientRect(); const tag = (e.className && e.className.baseVal === undefined ? e.className : e.getAttribute('class') || e.tagName).toString().split(' ')[0] || e.tagName;
      const inline = getComputedStyle(e).display === 'inline' || e.classList.contains('st-w');
      if (!inline && (r.width < 24 || r.height < 24)) out.tiny.push(tag + ' ' + Math.round(r.width) + 'x' + Math.round(r.height));
      else if (!inline && (r.width < 44 || r.height < 44)) out.small.push(tag + ' ' + Math.round(r.width) + 'x' + Math.round(r.height));
      const name = (e.getAttribute('aria-label') || e.textContent || e.getAttribute('title') || '').trim();
      if (!name && e.tagName !== 'INPUT' && !e.querySelector('input')) out.noname.push(tag);
    }
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n; (n = walker.nextNode());) {
      const t = n.textContent.trim(); if (t.length < 2) continue;
      const el = n.parentElement; if (!el || !vis(el) || seen.has('c:' + el)) continue;
      if (el.closest('svg')) continue;
      const s = getComputedStyle(el); const col = rgba(s.color); if (col[3] < 0.05) continue;
      const b = bg(el); const fg = over(col, b); const rr = ratio(fg, b);
      const size = parseFloat(s.fontSize), bold = +s.fontWeight >= 700; const large = size >= 24 || (size >= 18.66 && bold);
      if (rr < (large ? 3 : 4.5)) out.contrast.push((el.className || el.tagName).toString().split(' ')[0] + ' "' + t.slice(0, 24) + '" ' + rr.toFixed(2));
      if (s.textTransform === 'uppercase') out.upper.push((el.className || el.tagName).toString().split(' ')[0]);
    }
  }
  const dedupe = (a) => { const m = {}; a.forEach((x) => { const k = x.replace(/ [\d.]+(x\d+)?$/, ''); m[k] = m[k] || x; }); return Object.values(m); };
  for (const k in out) out[k] = dedupe(out[k]);
  out.overflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
  out.h = [...panel.querySelectorAll('h1,h2,h3,h4')].map((h) => h.tagName).join('');
  return out;
})()`;

try {
  let target;
  for (let k = 0; k < 40 && !target; k++) { await sleep(250); try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page'); } catch {} }
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { pending.get(d.id)(d.result); pending.delete(d.id); } else if (d.method) events.push(d); };
  await send('Runtime.enable'); await send('Log.enable');
  for (const url of urls) {
    for (const w of [375, 1280]) {
      events.length = 0;
      await send('Emulation.setDeviceMetricsOverride', { width: w, height: 860, deviceScaleFactor: 1, mobile: w < 600 });
      await send('Page.navigate', { url });
      await sleep(3000);
      const tabs = await ev(`[...document.querySelectorAll('.lx-tab')].map((t) => t.dataset.tab)`);
      const rows = [];
      for (const t of tabs) {
        await ev(`(async () => { document.getElementById('t-${t}').click(); document.querySelectorAll('.vz').forEach((v) => v.classList.add('is-in')); await new Promise((r) => setTimeout(r, 900)); })()`);
        const r = await ev(CHECK);
        rows.push([t, r]);
      }
      const errs = events.filter((e) => e.method === 'Runtime.exceptionThrown' || (e.method === 'Log.entryAdded' && e.params.entry.level === 'error')).map((e) => (e.params.exceptionDetails?.exception?.description || e.params.entry?.text || '').split('\n')[0]);
      console.log(`\n=== ${url}  @${w}px  ошибок консоли: ${errs.length}${errs.length ? ' → ' + [...new Set(errs)].join(' | ') : ''}`);
      for (const [t, r] of rows) {
        const bits = [];
        if (r.overflow > 0) bits.push(`ПРОКРУТКА ВБОК ${r.overflow}px`);
        if (r.tiny.length) bits.push(`<24px: ${r.tiny.join(', ')}`);
        if (r.small.length) bits.push(`<44px: ${r.small.join(', ')}`);
        if (r.contrast.length) bits.push(`контраст: ${r.contrast.join('; ')}`);
        if (r.noname.length) bits.push(`без имени: ${r.noname.join(', ')}`);
        if (r.upper.length) bits.push(`uppercase: ${[...new Set(r.upper)].join(', ')}`);
        console.log(`  ${t.padEnd(11)} h:${r.h || '-'}  ${bits.length ? bits.join('  ||  ') : 'ok'}`);
      }
    }
    // глубокая ссылка и «Назад»
    await send('Page.navigate', { url: url + '#sozluk' }); await sleep(2500);
    const deep = await ev(`document.querySelector('.lx-panel.is-active')?.id`);
    await ev(`document.getElementById('t-practice').click()`); await sleep(500);
    await ev(`history.back()`); await sleep(900);
    const back = await ev(`location.hash + ' → ' + (document.querySelector('.lx-panel.is-active')?.id || 'нет активной')`);
    console.log(`  deep-link #sozluk → ${deep};  после «Назад»: ${back}`);
  }
} finally { try { ws?.close(); } catch {} proc.kill(); }
