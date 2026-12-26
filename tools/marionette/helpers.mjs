// SPDX-License-Identifier: GPL-3.0-or-later
// Chrome-context helpers for extension glue tests: clipboard access.

/**
 * Reads Firefox's own clipboard (in headless mode an in-process clipboard).
 * @param {import("./firefox.mjs").Session} session
 * @param {string[]} flavors
 */
export function readClipboard(session, flavors = ["text/html", "text/plain"]) {
  return session.chrome(
    `const out = {};
     for (const flavor of arguments[0]) {
       const trans = Cc["@mozilla.org/widget/transferable;1"].createInstance(Ci.nsITransferable);
       trans.init(null);
       trans.addDataFlavor(flavor);
       try {
         Services.clipboard.getData(trans, Ci.nsIClipboard.kGlobalClipboard, window.browsingContext.currentWindowContext);
         const data = {};
         trans.getTransferData(flavor, data);
         out[flavor] = data.value.QueryInterface(Ci.nsISupportsString).data;
       } catch (e) {
         out[flavor] = null;
       }
     }
     return out;`,
    flavors,
  );
}

/** @param {import("./firefox.mjs").Session} session */
export function clearClipboard(session) {
  return session.chrome("Services.clipboard.emptyClipboard(Ci.nsIClipboard.kGlobalClipboard); return true;");
}
