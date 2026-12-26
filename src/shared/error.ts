// SPDX-License-Identifier: GPL-3.0-or-later
/** What a thrown value says, Error or not. */
export const errorText = (e: unknown): string => (e instanceof Error ? e.message : String(e));
