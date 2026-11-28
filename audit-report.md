# Nudge 5x Automated E2E Audit Report

Generated: 2026-11-27T21:01:09.719Z

## 1. Test Pass/Fail Matrix (5 Consecutive Runs)

| Test | Pass Rate | Status | Sample Error |
| --- | --- | --- | --- |
| A. Service Worker, Manifest & Storage Health | 5/5 | PASS | — |
| B. Landing Page UI, Nav Routing, Quick-Select & Interactive Preview | 5/5 | PASS | — |
| C. Content Script Webpage Highlighting, Hover Card & Site Blocking | 5/5 | PASS | — |
| D. Text-Selection Translation Hover Card | 5/5 | PASS | — |
| E. Difficulty Levels Differentiation (Beginner vs Advanced) | 5/5 | PASS | — |
| F. Practice Test Modes, Strict Accuracy Rubric, Save Fix & Persistence | 4/5 | FLAKY | Error: [2mexpect([22m[31mreceived[39m[2m).[22mtoBe[2m([22m[32mexpected[39m[2m) // Object.is equality[22m |
| G. Popup, Preferences & Account UI Render Health | 5/5 | PASS | — |

## 2. Latency Summary (Wall-Clock ms)

| Feature | Samples | Min (ms) | Median (ms) | Max (ms) | Budget (>4000ms) |
| --- | --- | --- | --- | --- | --- |
| page_highlight | 5 | 3989 | 4034 | 4053 | LATENCY_WARNING |
| selection_translate | 5 | 1414 | 1633 | 1711 | OK |
| get_cards_beginner | 5 | 2660 | 2726 | 2981 | OK |
| get_cards_advanced | 5 | 2034 | 2228 | 2372 | OK |
| generate_test_prompt | 5 | 1393 | 1900 | 1942 | OK |
| evaluate_test_wrong_lang | 5 | 2362 | 2451 | 2913 | OK |
| evaluate_test_minor_errors | 5 | 999 | 1633 | 1955 | OK |
| evaluate_test_correct | 4 | 1207 | 1242 | 1318 | OK |

## 3. Console, Page, Network & Service Worker Errors

- Service Worker Errors: 0
- Page Errors: 0
- Console Errors: 0
- Network Errors (>=400 / failed): 0

## 4. Failure Details & Stack Traces

### F. Practice Test Modes, Strict Accuracy Rubric, Save Fix & Persistence (4/5 — FLAKY)
```
Error: [2mexpect([22m[31mreceived[39m[2m).[22mtoBe[2m([22m[32mexpected[39m[2m) // Object.is equality[22m

Expected: [32mtrue[39m
Received: [31mfalse[39m
    at C:\Users\Hadin\Downloads\nudge1\tests\e2e\nudge-full.spec.mjs:295:26
```
