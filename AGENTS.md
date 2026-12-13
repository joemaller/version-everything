# version-everything

A small Node.js CLI and library that writes one version string (from `package.json`) into many kinds of files: JSON, XML, plists, YAML and plain text (PHP, CSS, Markdown, Dockerfiles, gettext and more). ESM-only, Node `>=22.18`. It usually runs inside an `npm version` script, so a wrong write ends up in a release — be conservative.

## Commands

    npm ci
    npm run test:ci     # vitest run, with coverage (what CI and publish run)
    npm test            # vitest watch mode
    npm run typecheck   # tsc, JSDoc types only (noEmit)
    node cli.js <files> [--dry-run] [--prefix ...]

- **Biome is configured (`biome.json`) but not installed** — it is not a devDependency. Run the version matching the `$schema` URL in `biome.json`: `npx --yes @biomejs/biome@<version> check .`. Never run bare `npx biome` — that npm package is unrelated/deprecated. Same trap for TypeScript: use `npm run typecheck`, never bare `npx tsc` (an unrelated squatter package).
- Check the published file set with `npm pack --dry-run` (`files` + `exports` in `package.json` are restrictive on purpose).

## Layout

- `index.js` — public library API (`versionEverything`, async). Finds `package.json`, loads config with cosmiconfig, expands globs, then calls `updateFile` per file. The `exports` map exposes only `.` and `./package.json`; deep imports are intentionally unsupported.
- `cli.js` — CLI entry point, not exported. Args parsing lives in `app/parse-args.js` (yargs).
- `app/update-file.js` — reads a file, picks a bumper by extension (`app/extension-map.js`), writes the result and logs it.
- `app/lib/bump-*.js` — one bumper per format. `bump-plain-text.js` holds the default regex patterns and the `semverRegex`. Structured formats run the plain-text prefix pass first and fall back to the parsed document when no prefix matches.
- `app/lib/normalize-prefixes.js`, `app/lib/regexp-escape-combine.js` — prefix handling and regex building.
- `test/` — Vitest suites, one or more per module. `test/fixtures/` holds input files; `test/lib/tmp-fixture.js` is the helper — follow the existing pattern so fixtures are never modified in place. `test/snapshots/` and `test/__snapshots__/` hold snapshot inputs/outputs.

## Conventions and rules for changes

- ES modules only (`"type": "module"`). Use `node:` imports and double quotes. `_err`/`_error` for ignored catch variables.
- Throw `Error` instances, never strings. The public API rejects its Promise rather than throwing synchronously.
- **Coverage stays at 100%** (statements, branches, functions, lines; enabled in `vitest.config.ts`). Add a test for every new branch.
- **Coverage is a floor, not a goal.** Don't write a test whose only purpose is executing a line or branch. Each test should protect an observable behavior, a documented contract, or a known regression — and should fail if that behavior breaks. If a branch can't be reached through public behavior, simplify or remove the code instead of adding a contrived test, a snapshot with no meaningful assertion, or a mock-call check that proves nothing about the outcome.
- **Regression tests must fail on the old code.** Write the failing test first (see history for #53, #55), then the fix. Before finishing, revert only the fix, confirm the new tests fail, then restore it — a test that passes either way is not a guard.
- **Prefer byte-identical assertions.** For file updates, assert output equals input with only the version replaced: formatting, comments, line endings and trailing newlines are preserved.
- Write assertions that can actually fail: `await expect(...).rejects.toThrow()`, not an unawaited `.catch()`. Permission tests that rely on `chmod` don't work as root or on Windows — mock the `EACCES` error instead (see `test/update-file.test.js`).
- **Don't reformat unrelated code.** Keep diffs minimal. Biome ignores fixtures and snapshots — never "fix" their formatting, because the formatting is often the point. Snapshot changes need a reason: list every one in the PR and why it changed.
- Link to the issue in code comments where behaviour was decided: `@link https://github.com/joemaller/version-everything/issues/<n>`.
- Commit messages are short and imperative, ending with the issue number, e.g. `Fall back to the parsed document when a prefix doesn't match (#55)`. PRs use `Closes #NN`; flag anything beyond the issue's scope in the PR description.
- Update the README matching any options or behaviour change (including the default plain-text pattern list and XML/YAML notes). The README is the user documentation.

### TypeScript (JSDoc only)

- There is no TS source to maintain except `vitest.config.ts`. Settings live in `tsconfig.json`; the key convention is `checkJs: false`, so a JS file opts in with a `// @ts-check` pragma. `@types/node` may be ahead of the `engines` floor in `package.json` — don't rely on newer Node APIs than the minimum supported version just because they type-check.
- Reuse the existing typedefs instead of redefining shapes: `Config` in `app/update-file.js` (the canonical config shape), `ParsedArgs` in `app/parse-args.js`, `XmlNode`/`XmlConfig` in `app/lib/bump-xml.js`.
- Callback parameters need explicit types — a contextual `any` does **not** suppress implicit-any errors. Annotate inline, e.g. `(/** @type {string} */ tag) => ...`.
- For deliberate violations in tests (wrong-arity calls, junk arguments), use `// @ts-expect-error <reason>` directly above the erroring line or argument. TypeScript errors on unused directives, so this also catches stale suppressions. Don't use it to hide ordinary annotation gaps.
- `parseArgs()` returns `false` for the version flag — callers and tests must narrow before accessing properties. `bumpPlainText()` returns `undefined` when nothing matches.
- `fs.Stats` fields are required, so `delete stats.atime` is TS2790. Strip fields by destructuring (`const { atime, atimeMs, ...rest } = stats`) when comparing.
- fast-xml-parser `preserveOrder` nodes are loosely shaped (`Record<string, any>`), and `nodeName()` can return `undefined` — guard or cast before indexing.

## Behavior that is easy to break

- **Unknown or missing extensions** are tried as naked JSON, then naked XML, then **plain text**, and finally YAML (#56). YAML runs only when the file parses as a mapping that already has a top-level `version` key; an unknown-extension file must never get a `version` key added. YAML is permissive enough to "parse" Dockerfiles and CSS, so keep it last.
- **Explicit `.yml`/`.yaml`** files go straight to the YAML bumper, which _does_ add a missing `version` key.
- **Prefixes:**
  - When any prefix is present, structured files get a plain-text pass first.
  - The structured update runs only if that pass finds nothing.
  - Any non-empty prefix also turns on the default patterns.
- **String prefixes are regex source**, not literals (documented in #67). Don't escape them.
- **Pattern capture groups are named** `vePre` / `veVer` / `vePost` (#53), so a user prefix with its own capture groups can't shift them. A user prefix that uses those names will throw, which is expected.
- **In the CLI**, `--prefix` and the file arguments must stay strings (#92). yargs would otherwise turn `1.0` or `2` into numbers. Keep `string: true` and `parse-positional-numbers: false`.
- **XML `<version>` elements:**
  - Only semvers in text or CDATA are replaced; surrounding text is kept, and CDATA stays CDATA.
  - Empty elements get the new version.
  - Elements that contain only other elements are left alone.
  - Mixed text plus CDATA is not updated.
- **Plain-text replacement** uses a replacer function, never a replacement string, so `$1` in matched text is never treated as replacement syntax. `semverRegex` is global — use it with `match`/`replace`, not `test`/`exec`.

## Workflow and release

- Work on a branch in a separate git worktree. Never stash, reset or switch branches in the maintainer's main checkout. Never force-push; to catch up with `main`, merge it into the branch rather than rebasing.
- Work is tracked in GitHub issues.
- CI runs `npm run test:ci` on the Node matrix in `.github/workflows/test-coverage.yml`; all entries must pass.
- Releases come from `npm version <level>`: it bumps `package.json` and the README heading (the `version` script runs this CLI on `README.md`), commits and tags. Pushing a `v*` tag runs the tests, publishes to npm with provenance, and creates a GitHub release with generated notes. **Agents should not run `npm version`, tag, or publish unless explicitly asked.**
