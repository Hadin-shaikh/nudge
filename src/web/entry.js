import * as ai from "../ai/index.js";

if (typeof window !== "undefined") {
  window.__nudgeWebAI = ai;
}

await import("../options/options.js");
await import("./sandbox.js");
