/**
 * One pop-up per visit (founder, 2026-12-29: there were too many). A visit is
 * the browser tab or the installed app until it is closed.
 *
 * "Well done" and the sugar notice always show, and use up the visit: one was
 * just earned, the other protects the prize. The install card and the feedback
 * boxes ask first with takeTurn(), and wait for another visit when something
 * has already been shown.
 */
const KEY = "gf_popup_visit";
export type Popup = "install" | "feedback" | "welldone" | "sugar-notice";

/** This pop-up is being shown now, whatever came before it. */
export function usedTurn(name: Popup): void {
  try {
    sessionStorage.setItem(KEY, name);
  } catch {
    /* storage blocked: nothing can be counted */
  }
}

/** May this pop-up show? Yes when nothing has yet, or when it is the one that did. */
export function takeTurn(name: Popup): boolean {
  try {
    const was = sessionStorage.getItem(KEY);
    if (was && was !== name) return false;
    sessionStorage.setItem(KEY, name);
  } catch {
    /* storage blocked: show it, as before */
  }
  return true;
}
