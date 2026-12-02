import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chromium, type Browser } from 'playwright';
import { allApps } from '../demo-apps/apps/index.ts';
import { mutate } from '../demo-apps/mutate.ts';
import { startDemoServer, type DemoServer } from '../demo-apps/server.ts';
import { snapshotPage, visiblePath } from '../src/agent/snapshot.ts';
import { BENCH_ATTR } from '../src/bench/scorer.ts';

let browser: Browser;
let srv: DemoServer;
beforeAll(async () => {
  browser = await chromium.launch();
  srv = await startDemoServer({ port: 0, apps: allApps, mutator: mutate });
});
afterAll(async () => {
  await browser?.close();
  await srv?.close();
});

describe('agent snapshot', () => {
  it('drops the port and the mutation settings from the path', () => {
    expect(visiblePath('http://127.0.0.1:4999/bookshop/?mut=heavy&seed=100&q=rust')).toBe('/bookshop/?q=rust');
  });

  it('lists page text and numbered elements, and never the ground-truth attribute', async () => {
    const page = await browser.newPage();
    try {
      await page.goto(`${srv.url}/bookshop/?mut=medium&seed=1`);
      const snap = await snapshotPage(page);
      expect(snap.startsWith('Page: /bookshop/\n')).toBe(true);
      expect(snap).toMatch(/\[0\] \w+ "/);
      expect(snap).not.toContain(BENCH_ATTR);
      expect(snap).not.toContain('bk.');
      expect(snap).not.toContain(String(srv.port));
    } finally {
      await page.close();
    }
  });

  it('shows typed values and the selected option', async () => {
    const page = await browser.newPage();
    try {
      await page.goto(`${srv.url}/__health`);
      await page.setContent('<label>City <input value="Boston"></label><label>Sort <select><option>Newest</option><option selected>Price</option></select></label><label><input type="checkbox" checked> Remote</label>');
      const snap = await snapshotPage(page);
      expect(snap).toContain('value="Boston"');
      expect(snap).toContain('selected="Price"');
      expect(snap).toContain('checked');
    } finally {
      await page.close();
    }
  });
});
