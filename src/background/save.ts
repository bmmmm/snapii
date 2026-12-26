// SPDX-License-Identifier: GPL-3.0-or-later
// One save, from the content script's model to the downloaded file: capture,
// hand the page back, OCR, render, download. The browser calls are
// parameters (main.ts wires the real ones) so unit tests can check the order.
import { makeFilename } from "../shared/filename.ts";
import { OCR_DISABLED } from "../shared/ocr.ts";
import type { VectorRenderInput } from "../shared/svg/vector.ts";
import type {
  CaptureModel,
  DocRect,
  ImageArea,
  OcrOutput,
  PageMeta,
  PageView,
  RasterTile,
  RenderInput,
  SaveError,
  SaveResponse,
  Settings,
  TextRun,
  ToContent,
} from "../shared/types.ts";
import { type CaptureResult, OutsideViewportError, TooLargeError } from "./capture.ts";

export interface SaveDeps {
  loadSettings(): Promise<Settings>;
  /** `page` is the viewport and density the content script saw (the Chromium capture needs them). */
  captureRegion(
    tabId: number,
    windowId: number,
    region: DocRect,
    settings: Settings,
    page: PageView,
  ): Promise<CaptureResult>;
  /** The pixels of a vector capture's patches (region-relative); none needs no capture. */
  capturePatches(
    tabId: number,
    windowId: number,
    region: DocRect,
    patches: readonly DocRect[],
    settings: Settings,
    page: PageMeta,
  ): Promise<CaptureResult>;
  /** Sends `message` to the tab's top frame (where content.js runs). */
  tellTab(tabId: number, message: ToContent): Promise<unknown>;
  recognize(
    areas: readonly ImageArea[],
    tiles: readonly RasterTile[],
    runs: readonly TextRun[],
  ): Promise<OcrOutput>;
  render(input: RenderInput): string;
  renderVector(input: VectorRenderInput): string;
  saveSvg(svg: string, filename: string, saveAs: boolean): Promise<unknown>;
  extensionVersion: string;
}

const errorText = (e: unknown): string => (e instanceof Error ? e.message : String(e));

function captureError(e: unknown): SaveError {
  if (e instanceof TooLargeError) return "too-large";
  if (e instanceof OutsideViewportError) return "outside-viewport";
  return "capture-failed";
}

/** The parts of `tabs.Tab` that say whether it can be captured. */
export interface SenderTab {
  id?: number | undefined;
  windowId?: number | undefined;
  /** Whether the tab is the selected tab of its window. */
  active: boolean;
}

/**
 * activeTab reaches the selected tab of a window only: captureVisibleTab
 * would capture another tab or reject with "Missing activeTab permission"
 * (S10).
 */
export function selectedTab(tab: SenderTab | undefined): { id: number; windowId: number } | null {
  if (!tab?.active || tab.id === undefined || tab.windowId === undefined) return null;
  return { id: tab.id, windowId: tab.windowId };
}

export const NOT_SELECTED = {
  ok: false,
  error: "capture-failed",
  detail: "only the selected tab of a window can be captured",
} as const;

export async function save(
  model: CaptureModel,
  sender: SenderTab | undefined,
  deps: SaveDeps,
): Promise<SaveResponse> {
  const tab = selectedTab(sender);
  if (!tab) return NOT_SELECTED;
  const settings = await deps.loadSettings();
  // The model says which output it was built for: the content script read the
  // settings when the session started, and they may have changed since.
  const { scene } = model;

  let captured: CaptureResult;
  try {
    captured = scene
      ? await deps.capturePatches(tab.id, tab.windowId, model.region, scene.patches, settings, model.page)
      : await deps.captureRegion(tab.id, tab.windowId, model.region, settings, model.page);
  } catch (e) {
    return { ok: false, error: captureError(e), detail: errorText(e) };
  }

  // The last tile is taken (captureRegion returns after it), so the page may
  // change again: the content script lifts its hover shield and closes the
  // overlay now instead of keeping the page blocked through OCR and download.
  // Not awaited: the save goes on whether or not the tab still listens.
  // Vector output has no OCR: there is no picture of the whole region to read.
  // The content script collects image areas only when OCR was on as the
  // session started; switched on since, there is nothing to recognise.
  const ocrOn = !scene && settings.ocr && model.imageAreas !== undefined;
  const areas = model.imageAreas ?? [];
  deps.tellTab(tab.id, { type: "captured", ocr: ocrOn && areas.length > 0 }).catch(() => {});

  // On the captured pixels, so the page is not read twice.
  const ocr = ocrOn ? await deps.recognize(areas, captured.tiles, model.runs) : OCR_DISABLED;

  let svg: string;
  try {
    const common = {
      ...model,
      tiles: captured.tiles,
      extensionVersion: deps.extensionVersion,
      zoom: captured.zoom,
      scale: captured.scale,
    };
    svg = scene ? deps.renderVector({ ...common, scene }) : deps.render({ ...common, ocr });
  } catch (e) {
    // SaveResponse has no render error; the capture is what produced nothing.
    return { ok: false, error: "capture-failed", detail: `render: ${errorText(e)}` };
  }

  const filename = makeFilename(model.page);
  const path = settings.saveFolder === "" ? filename : `${settings.saveFolder}/${filename}`;
  try {
    await deps.saveSvg(svg, path, settings.saveAs);
  } catch (e) {
    // Includes "Download canceled by the user" from the Save-as dialog (S9).
    return { ok: false, error: "download-failed", detail: errorText(e) };
  }
  return { ok: true, filename };
}
