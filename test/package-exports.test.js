// @ts-check

import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const packageJson = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8"),
);

/**
 * Import a specifier from the repo root in a fresh Node process, using the
 * package's self-reference so the exports map is applied.
 * @param {string} specifier
 * @returns {{ ok: boolean, code?: string, url?: string, type?: string }}
 */
const importFromRoot = (specifier) => {
  const script = `
    const specifier = ${JSON.stringify(specifier)};
    try {
      const mod = await import(specifier);
      const url = import.meta.resolve(specifier);
      console.log(JSON.stringify({ ok: true, url, type: typeof mod.default }));
    } catch (err) {
      console.log(JSON.stringify({ ok: false, code: err.code }));
    }
  `;
  const { stdout } = spawnSync(
    process.execPath,
    ["--input-type=module", "-e", script],
    { cwd: repoRoot, encoding: "utf8" },
  );
  return JSON.parse(stdout);
};

describe("package exports map", () => {
  test("exports only the package root and package.json", () => {
    expect(packageJson.exports).toStrictEqual({
      ".": "./index.js",
      "./package.json": "./package.json",
    });
  });

  test("package root resolves to index.js with a default function export", () => {
    const result = importFromRoot("version-everything");
    expect(result.ok).toBe(true);
    expect(result.url).toBe(new URL("../index.js", import.meta.url).href);
    expect(result.type).toBe("function");
  });

  test.each([
    "version-everything/app/update-file.js",
    "version-everything/cli.js",
  ])("deep import %s is not exported", (specifier) => {
    const result = importFromRoot(specifier);
    expect(result).toStrictEqual({
      ok: false,
      code: "ERR_PACKAGE_PATH_NOT_EXPORTED",
    });
  });
});
