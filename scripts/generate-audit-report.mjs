import fs from "node:fs";
import path from "node:path";

const rawPath = path.resolve(process.cwd(), "audit-raw.json");
const diagPath = path.resolve(process.cwd(), "tests/e2e/.diagnostics.jsonl");
const outPath = path.resolve(process.cwd(), "audit-report.md");

if (!fs.existsSync(rawPath)) {
  console.error("audit-raw.json not found");
  process.exit(1);
}

const raw = JSON.parse(fs.readFileSync(rawPath, "utf8"));
const diagLines = fs.existsSync(diagPath)
  ? fs
      .readFileSync(diagPath, "utf8")
      .split(/\r?\n/)
      .filter(Boolean)
      .map((l) => JSON.parse(l))
  : [];

// Collect all specs recursively
const specs = [];
function walkSuites(suites) {
  for (const s of suites || []) {
    for (const sp of s.specs || []) specs.push(sp);
    walkSuites(s.suites);
  }
}
walkSuites(raw.suites);

const byTitle = new Map();
for (const sp of specs) {
  const arr = byTitle.get(sp.title) || [];
  for (const t of sp.tests || []) {
    for (const r of t.results || []) {
      arr.push(r);
    }
  }
  byTitle.set(sp.title, arr);
}

const latencyMap = new Map();
const allConsoleErrors = [];
const allPageErrors = [];
const allNetworkErrors = [];
const allSwErrors = [];

for (const d of diagLines) {
  for (const e of d.consoleErrors || []) allConsoleErrors.push(`${d.testTitle} (#${d.repeatIndex + 1}): ${e}`);
  for (const e of d.pageErrors || []) allPageErrors.push(`${d.testTitle} (#${d.repeatIndex + 1}): ${e}`);
  for (const e of d.networkErrors || []) allNetworkErrors.push(`${d.testTitle} (#${d.repeatIndex + 1}): ${e}`);
  for (const e of d.swErrors || []) allSwErrors.push(`${d.testTitle} (#${d.repeatIndex + 1}): ${e}`);
  for (const l of d.latencies || []) {
    const list = latencyMap.get(l.feature) || [];
    list.push(l.ms);
    latencyMap.set(l.feature, list);
  }
}

const median = (arr) => {
  const s = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : Math.round((s[mid - 1] + s[mid]) / 2);
};

const lines = [];
lines.push("# Nudge 5x Automated E2E Audit Report");
lines.push("");
lines.push(`Generated: ${new Date().toISOString()}`);
lines.push("");
lines.push("## 1. Test Pass/Fail Matrix (5 Consecutive Runs)");
lines.push("");
lines.push("| Test | Pass Rate | Status | Sample Error |");
lines.push("| --- | --- | --- | --- |");

const failures = [];
for (const [title, results] of byTitle.entries()) {
  const passed = results.filter((r) => r.status === "passed").length;
  const total = results.length;
  const status = passed === total ? "PASS" : passed === 0 ? "FAIL" : "FLAKY";
  const errResult = results.find((r) => r.status !== "passed");
  const errMsg = errResult?.error?.message?.split(/\r?\n/)[0]?.replace(/\|/g, "\\|") || "—";
  lines.push(`| ${title} | ${passed}/${total} | ${status} | ${errMsg} |`);
  if (errResult) {
    failures.push({ title, status, passed, total, error: errResult.error });
  }
}

lines.push("");
lines.push("## 2. Latency Summary (Wall-Clock ms)");
lines.push("");
lines.push("| Feature | Samples | Min (ms) | Median (ms) | Max (ms) | Budget (>4000ms) |");
lines.push("| --- | --- | --- | --- | --- | --- |");
for (const [feature, arr] of latencyMap.entries()) {
  const min = Math.min(...arr);
  const med = median(arr);
  const max = Math.max(...arr);
  const flag = max > 4000 ? "LATENCY_WARNING" : "OK";
  lines.push(`| ${feature} | ${arr.length} | ${min} | ${med} | ${max} | ${flag} |`);
}

lines.push("");
lines.push("## 3. Console, Page, Network & Service Worker Errors");
lines.push("");
lines.push(`- Service Worker Errors: ${allSwErrors.length}`);
for (const e of allSwErrors.slice(0, 20)) lines.push(`  - \`${e}\``);
lines.push(`- Page Errors: ${allPageErrors.length}`);
for (const e of allPageErrors.slice(0, 20)) lines.push(`  - \`${e}\``);
lines.push(`- Console Errors: ${allConsoleErrors.length}`);
for (const e of allConsoleErrors.slice(0, 20)) lines.push(`  - \`${e}\``);
lines.push(`- Network Errors (>=400 / failed): ${allNetworkErrors.length}`);
for (const e of allNetworkErrors.slice(0, 20)) lines.push(`  - \`${e}\``);

lines.push("");
lines.push("## 4. Failure Details & Stack Traces");
lines.push("");
if (!failures.length) {
  lines.push("All tests passed 5/5 with zero flakiness.");
} else {
  for (const f of failures) {
    lines.push(`### ${f.title} (${f.passed}/${f.total} — ${f.status})`);
    lines.push("```");
    lines.push(f.error?.stack || f.error?.message || "Unknown error");
    lines.push("```");
    lines.push("");
  }
}

fs.writeFileSync(outPath, lines.join("\n"), "utf8");
console.log(`Wrote ${outPath}`);
