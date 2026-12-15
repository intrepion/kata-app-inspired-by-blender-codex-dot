# Formyard authored coverage

With Node 24, run `npm ci --prefix .github/coverage`, then `npm --prefix .github/coverage run report`.
This reports all authored runtime TypeScript and the local preview server. It uses the shipped geometry/model suite, DOM and Canvas fixtures exercising the actual editor handlers and renderer draw calls, and exact ordinary loopback asset serving. The fixtures do not establish raster appearance in a real browser. The report changes no runtime files and imposes no coverage gate.

### Optional Chromium coverage

From the repository root, with Chromium already installed:

```sh
npm ci --prefix .github/coverage --ignore-scripts
npm ci --prefix .github/coverage/browser-tools --ignore-scripts
CHROMIUM_EXECUTABLE=/path/to/chromium node .github/coverage/report.cjs --browser
```

This runs Formyard over loopback in an isolated browser context. It checks
scene editing, undo and redo, reload persistence, wireframe rendering, OBJ
download, and project import recovery and confirmation. The same interactions
run against the instrumented copy; counters are merged only after source-map
validation. The default CI report remains unchanged.

Set `COVERAGE_DETAILS` to an absolute path to save the detailed authored
statement, function, and branch counters alongside the summary.

### Remaining defensive branches

Three branches remain in the report. The Undo and Redo handlers defensively
accept a missing history snapshot, but their controls are disabled in that
state; tests check that the shortcuts also leave empty history alone. The
preview server repeats its path containment check after rejecting dot-leading
components and alternate separators. Tests check the public rejection response
without bypassing the earlier checks.
