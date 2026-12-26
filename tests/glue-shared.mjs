// SPDX-License-Identifier: GPL-3.0-or-later
// Helpers the Firefox and Chromium glue tests share. `g` is a suite's startGlue().
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/** Texts of the runs inside <g id="..."> (one line in the file). */
export function layerRuns(text, id) {
  const m = new RegExp(`<g id="${id}"[^>]*>(.*)</g>$`, "m").exec(text);
  if (!m) return [];
  return [...m[1].matchAll(/<text [^>]*font-size[^>]*>([^<]*)<\/text>/g)].map((r) =>
    r[1].replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">"),
  );
}

export const wordsOf = (strings) =>
  strings
    .join(" ")
    .split(/\s+/)
    .map((w) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ""))
    .filter(Boolean);

/** The blocks of a copied text, each on one line: where a paragraph wraps is up to the machine's fonts. */
export const blocksOf = (plain) => plain.split("\n\n").map((block) => block.replace(/\s+/g, " "));

/** The middle of the glyph after the "|" in `at`, a text found in `selector`, and the glyph's top and bottom. */
export function glyph(g, selector, at) {
  return g.content(
    `const el = document.querySelector(arguments[0]);
     let index = el.textContent.indexOf(arguments[1].replace("|", "")) + arguments[1].indexOf("|");
     const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
     for (let n = walker.nextNode(); n; n = walker.nextNode()) {
       if (index < n.data.length) {
         const range = document.createRange();
         range.setStart(n, index);
         range.setEnd(n, index + 1);
         const r = range.getBoundingClientRect();
         return { x: r.x + r.width / 2, top: r.top, bottom: r.bottom };
       }
       index -= n.data.length;
     }
     return null;`,
    selector,
    at,
  );
}

/** Waits for a finished .svg inside `dir`; nothing may have gone to the download folder itself (`topLevel` is its list from before). */
export async function fileIn(g, dir, topLevel) {
  const target = join(g.downloads, dir);
  const name = await g.until(
    () => (existsSync(target) ? readdirSync(target).find((f) => f.endsWith(".svg")) : null),
    `a .svg in ${dir}`,
  );
  await g.until(
    () => readFileSync(join(target, name), "utf8").trimEnd().endsWith("</svg>"),
    `${name} to be complete`,
  );
  assert.deepEqual(g.svgFiles(), topLevel);
  return name;
}
