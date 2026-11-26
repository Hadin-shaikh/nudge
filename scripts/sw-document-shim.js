/**
 * Minimal document shim for the service worker bundle.
 * Firebase App Check SDK references document.createElement / document.body / document.head
 * unconditionally during module init. These paths are never reached in the SW
 * (guarded by typeof window), but the mere reference throws in a SW context.
 * This shim provides harmless no-ops so the bundle loads cleanly.
 */
if (typeof document === "undefined") {
  const noop = () => ({
    appendChild: noop,
    setAttribute: noop,
    addEventListener: noop,
    removeEventListener: noop,
    style: {},
    remove: noop,
    src: "",
  });
  globalThis.document = {
    createElement: noop,
    body: { appendChild: noop },
    head: { appendChild: noop },
    querySelector: () => null,
    getElementById: () => null,
    createEvent: () => ({ initEvent: noop }),
  };
}
