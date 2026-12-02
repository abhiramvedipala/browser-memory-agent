import type { Page } from 'playwright';
import { recordedUrl } from '../recorder/url.ts';
import { collectCandidates, type Candidate } from '../replay/candidates.ts';

const MAX_PAGE_TEXT = 2000;
const MAX_CONTEXT = 80;

/** Path and query only: no port, so recorded requests match on any machine, and no mutation settings. */
export function visiblePath(url: string): string {
  const u = new URL(recordedUrl(url));
  return `${u.pathname}${u.search}`;
}

function line(c: Candidate, state: string): string {
  const parts = [`[${c.idx}] ${c.role || c.tag} "${c.accessibleName}"`];
  if (c.placeholder && c.placeholder !== c.accessibleName) parts.push(`placeholder="${c.placeholder}"`);
  if (c.tag === 'select') parts.push(`options: ${c.text}`);
  if (state) parts.push(state);
  if (c.disabled) parts.push('(disabled)');
  if (c.nearbyText) parts.push(`near: ${c.nearbyText.slice(0, MAX_CONTEXT)}`);
  return parts.join(' ');
}

/** What the agent sees: the page's visible text and its interactive elements, numbered. */
export async function snapshotPage(page: Page): Promise<string> {
  const cands = await collectCandidates(page);
  const states = await page.evaluate(() => {
    const out: Record<string, string> = {};
    for (const el of document.querySelectorAll('[data-bma-cand]')) {
      const input = el as HTMLInputElement;
      let state = '';
      if (input.type === 'checkbox' || input.type === 'radio') state = input.checked ? 'checked' : 'not checked';
      else if (el.tagName === 'SELECT') state = `selected="${(el as HTMLSelectElement).selectedOptions[0]?.textContent?.trim() ?? ''}"`;
      else if ((el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') && input.value) state = `value="${input.value}"`;
      out[el.getAttribute('data-bma-cand') ?? ''] = state;
    }
    return out;
  });
  const text = (await page.evaluate(() => document.body.innerText)).replace(/\n{2,}/g, '\n').slice(0, MAX_PAGE_TEXT);
  return `Page: ${visiblePath(page.url())}\n${text}\n\nElements:\n${cands.map((c) => line(c, states[String(c.idx)] ?? '')).join('\n')}`;
}
