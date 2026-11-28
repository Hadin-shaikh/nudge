import * as webAI from "./ai-client.js";

if (typeof window !== "undefined") {
  window.__nudgeWebAI = webAI;
}

await import("../options/options.js");
await import("./auth-web.js");
await import("./sandbox.js");
