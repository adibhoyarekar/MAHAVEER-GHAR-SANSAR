/**
 * Tiny bridge between the service worker (main.jsx) and the update banner.
 * `announceUpdate` is called when a new version has been downloaded;
 * `applyUpdate` activates it and reloads.
 */
let apply = null;
const listeners = new Set();

export function announceUpdate(updateSW) {
  apply = updateSW;
  listeners.forEach((fn) => fn(true));
}

export function applyUpdate() {
  if (apply) apply(true);
}

export function onUpdateReady(fn) {
  listeners.add(fn);
  if (apply) fn(true);
  return () => listeners.delete(fn);
}
