// SPDX-License-Identifier: GPL-3.0-or-later
// What several layout specs do with a page. Not a spec: it holds no tests.
import { expect, type Page } from "@playwright/test";

/** Files in tests/fixtures that are not extraction fixtures. */
export const NOT_FIXTURES = new Set([
  "smoke.html",
  "overlay.html",
  "overlay-csp.html",
  "rtl-scrolled.html",
  "copy-ocr.html",
]);

/**
 * Loads a fixture with the harness. Shadow roots are forced open: the
 * extractor in the content-script world reaches the overlay's closed root
 * through openOrClosedShadowRoot, which page scripts do not have, so only an
 * open root lets this page-context run see the toolbar the way the extension
 * would (and lets the spec read the toast).
 *
 * `fixture` is a file in tests/fixtures, or an absolute path under tests/.
 */
export async function load(page: Page, fixture: string): Promise<void> {
  await page.goto(fixture.startsWith("/") ? fixture : `/fixtures/${fixture}`);
  await page.addScriptTag({ path: "dist-test/harness.js" });
  await page.evaluate(() => {
    const orig = Element.prototype.attachShadow;
    Element.prototype.attachShadow = function (init: ShadowRootInit): ShadowRoot {
      return orig.call(this, { ...init, mode: "open" });
    };
  });
}

export function toastText(page: Page): Promise<string | null> {
  return page.evaluate(
    () => document.querySelector("snapii-toast")?.shadowRoot?.querySelector(".toast")?.textContent ?? null,
  );
}

export function hostState(page: Page): Promise<{ attached: boolean; display: string | null }> {
  return page.evaluate(() => {
    const host = document.querySelector("snapii-overlay");
    return { attached: !!host?.isConnected, display: host ? getComputedStyle(host).display : null };
  });
}

/** Clicks a toolbar button and waits for its toast (none: does not wait). */
export async function clickButton(
  page: Page,
  action: "save" | "copy-text" | "copy-link" | "copy-page-link",
  toast?: string,
): Promise<void> {
  const button = await page.evaluate((action) => {
    const b = document
      .querySelector("snapii-overlay")
      ?.shadowRoot?.querySelector(`[data-action="${action}"]`)
      ?.getBoundingClientRect();
    return b ? { x: b.x + b.width / 2, y: b.y + b.height / 2 } : null;
  }, action);
  if (!button) throw new Error(`no ${action} button`);
  await page.mouse.click(button.x, button.y);
  if (toast !== undefined) await expect.poll(() => toastText(page)).toBe(toast);
}

/** Element pick of #id (pointer on it, ArrowUp `up` times), as a user selects it. */
export async function pickElement(page: Page, id: string, up = 0): Promise<void> {
  const r = await page.evaluate((id) => {
    const b = document.getElementById(id)?.getBoundingClientRect();
    return b ? { x: b.x + 10, y: b.y + b.height / 2 } : null;
  }, id);
  if (!r) throw new Error(`no #${id}`);
  await page.mouse.move(r.x, r.y);
  await page.mouse.down();
  await page.mouse.up();
  for (let i = 0; i < up; i++) await page.keyboard.press("ArrowUp");
}

export async function drag(page: Page, x0: number, y0: number, x1: number, y1: number): Promise<void> {
  await page.mouse.move(x0, y0);
  await page.mouse.down();
  await page.mouse.move(x1, y1, { steps: 4 });
  await page.mouse.up();
}
