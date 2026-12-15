/** Enhance native modal behavior with predictable Tab wrapping and scroll lock.
 * Kept independent of React so real-browser fixtures exercise the same helper. */
export function setupModalDialog(element: HTMLDialogElement, restore: HTMLElement | null) {
  const previous = document.body.style.overflow;
  const trap = (event: KeyboardEvent) => {
    if (event.key !== "Tab" || event.ctrlKey || event.metaKey || event.altKey) return;
    const controls = Array.from(element.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),input:not([disabled]):not([type="hidden"]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')).filter(control => control.getClientRects().length > 0 && !control.closest("fieldset[disabled]"));
    const first = controls[0], last = controls.at(-1);
    if (!first || !last) { event.preventDefault(); element.focus(); return; }
    if (event.shiftKey && (document.activeElement === first || !element.contains(document.activeElement))) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && (document.activeElement === last || !element.contains(document.activeElement))) { event.preventDefault(); first.focus(); }
  };
  element.showModal(); document.body.style.overflow = "hidden";
  element.addEventListener("keydown", trap);
  return () => { element.removeEventListener("keydown", trap); element.close(); document.body.style.overflow = previous; restore?.focus(); };
}
