/**
 * Wails v2 Go bindings for the App struct.
 *
 * Hand-written to match the exported methods in app.go.
 * In the Wails shell, window.go.main.App is injected automatically.
 * Outside Wails (browser dev), these return stub/mock data so the UI can be
 * developed without a real OBD adapter.
 */

const isWails = typeof window !== 'undefined' && window.go !== undefined;

function call(method, ...args) {
  if (isWails) {
    return window.go.main.App[method](...args);
  }
  return Promise.reject(new Error('Not running inside Wails'));
}

// ── Adapter Discovery ────────────────────────────────────────────────────────

/**
 * @returns {Promise<Array<{port: string, name: string, vid: string, pid: string, isKnownOBD: boolean}>>}
 */
export function GetAvailableAdapters() {
  return call('GetAvailableAdapters');
}

// ── Connection ───────────────────────────────────────────────────────────────

/**
 * @param {string} port
 * @param {number} baudRate
 * @returns {Promise<void>}
 */
export function Connect(port, baudRate) {
  return call('Connect', port, baudRate);
}

/**
 * @returns {Promise<void>}
 */
export function Disconnect() {
  return call('Disconnect');
}

/**
 * @returns {Promise<{connected: boolean, port: string, baudRate: number, protocol: string, firmwareVer: string, vin: string, connectedAt: string}>}
 */
export function GetConnectionStatus() {
  return call('GetConnectionStatus');
}

// ── Live Data ────────────────────────────────────────────────────────────────

/**
 * @param {string[]} pids  e.g. ["0C", "0D", "05"]
 * @returns {Promise<Record<string, number>>}
 */
export function ReadLivePIDs(pids) {
  return call('ReadLivePIDs', pids);
}

/**
 * @param {string[]} pids
 * @returns {Promise<void>}
 */
export function StartLiveData(pids) {
  return call('StartLiveData', pids);
}

/**
 * @returns {Promise<void>}
 */
export function StopLiveData() {
  return call('StopLiveData');
}

// ── DTCs ─────────────────────────────────────────────────────────────────────

/**
 * @returns {Promise<Array<{code: string, category: string, description: string, status: string, firstSeen: string}>>}
 */
export function ReadDTCs() {
  return call('ReadDTCs');
}

/**
 * Snapshot of engine data the ECU stored when a fault code set (OBD mode 02).
 * @returns {Promise<{dtc: string, description: string, readings: Array<{pid: number, name: string, value: number, unit: string, text?: string}>}>}
 */
export function ReadFreezeFrame() {
  return call('ReadFreezeFrame');
}

/**
 * @returns {Promise<void>}
 */
export function ClearDTCs() {
  return call('ClearDTCs');
}

// ── VIN ──────────────────────────────────────────────────────────────────────

/**
 * @returns {Promise<string>}
 */
export function ReadVIN() {
  return call('ReadVIN');
}
