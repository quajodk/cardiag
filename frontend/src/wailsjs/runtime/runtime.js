/**
 * Wails v2 Runtime shim.
 *
 * In production (wails build / wails dev), Wails injects the real runtime at
 * window.runtime. This shim provides the same API surface so the frontend
 * compiles and works in both the real Wails shell and standalone browser dev
 * mode (where it shows stub data).
 */

const isWails = typeof window !== 'undefined' && window.runtime !== undefined;

// ── Event bus ───────────────────────────────────────────────────────────────

/**
 * Subscribe to a Wails backend event.
 * @param {string} eventName
 * @param {function} callback
 * @returns {function} unsubscribe function
 */
export function EventsOn(eventName, callback) {
  if (isWails) {
    return window.runtime.EventsOn(eventName, callback);
  }
  // Browser-only shim: no-op, returns a no-op unsubscribe
  return () => {};
}

/**
 * Emit a Wails event from the frontend.
 * @param {string} eventName
 * @param {...any} data
 */
export function EventsEmit(eventName, ...data) {
  if (isWails) {
    window.runtime.EventsEmit(eventName, ...data);
  }
}

/**
 * Subscribe to a Wails event once.
 * @param {string} eventName
 * @param {function} callback
 */
export function EventsOnce(eventName, callback) {
  if (isWails) {
    window.runtime.EventsOnce(eventName, callback);
  }
}

/**
 * Unsubscribe from a Wails event.
 * @param {string} eventName
 * @param {...function} callbacks
 */
export function EventsOff(eventName, ...callbacks) {
  if (isWails) {
    window.runtime.EventsOff(eventName, ...callbacks);
  }
}

// ── Window management ────────────────────────────────────────────────────────

export function WindowMinimise() {
  if (isWails) window.runtime.WindowMinimise();
}

export function WindowMaximise() {
  if (isWails) window.runtime.WindowMaximise();
}

export function WindowClose() {
  if (isWails) window.runtime.WindowClose();
}

export function WindowToggleMaximise() {
  if (isWails) window.runtime.WindowToggleMaximise();
}

// ── Logging ──────────────────────────────────────────────────────────────────

export function LogInfo(msg) {
  if (isWails) { window.runtime.LogInfo(msg); } else { console.info('[CarDiag]', msg); }
}

export function LogError(msg) {
  if (isWails) { window.runtime.LogError(msg); } else { console.error('[CarDiag]', msg); }
}
