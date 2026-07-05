export function EventsOn(eventName: string, callback: (...data: unknown[]) => void): () => void
export function EventsEmit(eventName: string, ...data: unknown[]): void
export function EventsOnce(eventName: string, callback: (...data: unknown[]) => void): void
export function EventsOff(eventName: string, ...callbacks: ((...data: unknown[]) => void)[]): void
export function WindowMinimise(): void
export function WindowMaximise(): void
export function WindowClose(): void
export function WindowToggleMaximise(): void
export function LogInfo(msg: string): void
export function LogError(msg: string): void
