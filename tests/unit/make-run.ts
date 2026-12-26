// SPDX-License-Identifier: GPL-3.0-or-later
import type { TextRun } from "../../src/shared/types.ts";

/** A text run for the renderer tests: one LTR word at the top left, plus `over`. */
export function makeRun(over: Partial<TextRun>): TextRun {
  return {
    text: "x",
    x: 0,
    y: 16,
    top: 2,
    width: 10,
    height: 18,
    fontFamily: "serif",
    fontSize: 16,
    fontWeight: 400,
    fontStyle: "normal",
    lang: null,
    dir: "ltr",
    href: null,
    line: 0,
    block: 0,
    ...over,
  };
}
