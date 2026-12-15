import pixelmatch from '/base/node_modules/pixelmatch/index.js';

const UPDATE = !!(window.__karma__ && window.__karma__.config.updateBaselines);
const THRESHOLD = 0.1;      // per-pixel color tolerance (0 strict .. 1 lenient)
const MAX_DIFF_RATIO = 0.0005; // allow up to 0.05% of pixels to differ

import { expect } from '/base/node_modules/chai/index.js';
export { expect };

export const sleep = ms => new Promise(r => setTimeout(r, ms));

/** Adds a fresh container div to the page and returns it. */
export function makeContainer(id = 'chartDiv') {
  const el = document.createElement('div');
  el.id = id;
  document.body.appendChild(el);
  return el;
}

/** Removes the chart + container (call from afterEach). */
export function cleanup(id = 'chartDiv') {
  try { window.zingchart.exec(id, 'destroy'); } catch (e) { /* not rendered */ }
  const el = document.getElementById(id);
  if (el) el.remove();
}

/** Resolves once ZingChart reports the chart in `id` has finished rendering. */
export function whenRendered(id, trigger) {
  return new Promise(resolve => {
    window.zingchart.bind(id, 'complete', () => setTimeout(resolve, 300));
    trigger();
  });
}

/** Wait for the chart to settle after an update (animations, redraws). */
export const settle = (ms = 800) => sleep(ms);

/** Rasterize the chart (SVG by default, canvas if the chart renders to canvas) into ImageData. */
async function snapshot(container) {
  const rect = container.getBoundingClientRect();
  const out = document.createElement('canvas');
  out.width = Math.round(rect.width);
  out.height = Math.round(rect.height);
  const ctx = out.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, out.width, out.height);

  for (const svg of container.querySelectorAll('svg')) {
    const r = svg.getBoundingClientRect();
    const clone = svg.cloneNode(true);
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');
    const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)], { type: 'image/svg+xml' }));
    const img = new Image();
    await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
    ctx.drawImage(img, r.left - rect.left, r.top - rect.top, r.width, r.height);
    URL.revokeObjectURL(url);
  }
  container.querySelectorAll('canvas').forEach(c => {
    const r = c.getBoundingClientRect();
    ctx.drawImage(c, r.left - rect.left, r.top - rect.top, r.width, r.height);
  });

  const data = ctx.getImageData(0, 0, out.width, out.height);
  // guard against vacuous tests: a chart must have painted something non-white
  let painted = 0;
  for (let i = 0; i < data.data.length; i += 4) {
    if (data.data[i] < 250 || data.data[i + 1] < 250 || data.data[i + 2] < 250) painted++;
  }
  expect(painted, 'chart rendered nothing (blank snapshot)').to.be.above(200);
  return { canvas: out, data };
}

const toBlob = canvas => new Promise(r => canvas.toBlob(r, 'image/png'));
const post = (url, blob) => fetch(url, { method: 'POST', body: blob });

async function loadBaseline(name) {
  const res = await fetch(`/base/test/baselines/${name}.png`);
  if (!res.ok) return null;
  const bmp = await createImageBitmap(await res.blob());
  const c = document.createElement('canvas');
  c.width = bmp.width; c.height = bmp.height;
  const ctx = c.getContext('2d');
  ctx.drawImage(bmp, 0, 0);
  return ctx.getImageData(0, 0, c.width, c.height);
}

/**
 * Compares the rendered chart inside `container` to test/baselines/<name>.png.
 * With UPDATE_BASELINES=1 the baseline is (re)written instead.
 * On mismatch a diff image is written to test/diffs/<name>.png.
 */
export async function expectMatchesBaseline(container, name) {
  const { canvas, data } = await snapshot(container);

  if (UPDATE) {
    await post(`/save/baselines/${name}.png`, await toBlob(canvas));
    return;
  }

  const base = await loadBaseline(name);
  if (!base) {
    throw new Error(`No baseline for "${name}". Run "npm run test:update" to create it.`);
  }
  expect(
    { w: data.width, h: data.height },
    'image size'
  ).to.deep.equal({ w: base.width, h: base.height });

  const { width, height } = base;
  const diff = new ImageData(width, height);
  const differences = pixelmatch(base.data, data.data, diff.data, width, height, {
    threshold: THRESHOLD,
    diffColor: [255, 82, 82]
  });
  const ratio = differences / (width * height);
  if (ratio > MAX_DIFF_RATIO) {
    const dc = document.createElement('canvas');
    dc.width = width; dc.height = height;
    dc.getContext('2d').putImageData(diff, 0, 0);
    await post(`/save/diffs/${name}.png`, await toBlob(dc));
  }
  expect(ratio, `${differences} pixels differ (see test/diffs/${name}.png)`)
    .to.be.at.most(MAX_DIFF_RATIO);
}
