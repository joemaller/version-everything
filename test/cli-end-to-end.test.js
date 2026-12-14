// @ts-check

import { spawnSync } from "node:child_process";
import {
  mkdtempSync,
  readFileSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, test } from "vitest";

const cli = fileURLToPath(new URL("../cli.js", import.meta.url));

describe("CLI end-to-end with number-like arguments", () => {
  /** @type {string} */
  let dir;

  beforeEach(() => {
    dir = mkdtempSync(path.join(tmpdir(), "version-everything-cli-"));
    writeFileSync(
      path.join(dir, "package.json"),
      JSON.stringify({ name: "cli-test", version: "3.4.5" }),
    );
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  /** @param {string[]} cliArgs */
  const runCli = (cliArgs) =>
    spawnSync(process.execPath, [cli, ...cliArgs], {
      cwd: dir,
      encoding: "utf8",
    });

  test("Mixed numeric and non-numeric prefixes update only the versions they precede", () => {
    const file = path.join(dir, "file.txt");
    writeFileSync(file, "1.01.2.3\nfoo:1.2.3\nother 1.2.3\n");

    const result = runCli(["--prefix", "1.0", "foo:", "--", "file.txt"]);

    expect(result.status).toBe(0);
    expect(readFileSync(file, "utf8")).toBe(
      "1.03.4.5\nfoo:3.4.5\nother 1.2.3\n",
    );
  });

  test("A number-like file name is updated", () => {
    const file = path.join(dir, "1.0");
    writeFileSync(file, "v1.2.3\n");

    const result = runCli(["1.0"]);

    expect(result.status).toBe(0);
    expect(readFileSync(file, "utf8")).toBe("v3.4.5\n");
  });

  // @link https://github.com/joemaller/version-everything/issues/86
  test("A missing file exits 1 and prints the error", () => {
    const result = runCli(["no-such-file.txt"]);

    expect(result.status).toBe(1);
    expect(result.stderr.trim()).toMatch(
      /^ENOENT: no such file or directory, open 'no-such-file\.txt'$/,
    );
  });

  test("Two missing files exit 1 and print both errors, after updating the other file", () => {
    const file = path.join(dir, "file.txt");
    writeFileSync(file, "v1.2.3\n");

    const result = runCli(["missing-one.txt", "file.txt", "missing-two.txt"]);

    expect(result.status).toBe(1);
    expect(result.stderr.trim().split("\n")).toEqual([
      expect.stringMatching(/^ENOENT: .*'missing-one\.txt'$/),
      expect.stringMatching(/^ENOENT: .*'missing-two\.txt'$/),
    ]);
    expect(readFileSync(file, "utf8")).toBe("v3.4.5\n");
  });

  // @link https://github.com/joemaller/version-everything/issues/65
  test("A file that can't be parsed exits 1 with its name and no stack trace", () => {
    const bad = path.join(dir, "malformed.json");
    const good = path.join(dir, "file.txt");
    writeFileSync(bad, '{"version":');
    writeFileSync(good, "v1.2.3\n");

    const result = runCli(["--quiet", "malformed.json", "file.txt"]);

    expect(result.status).toBe(1);
    expect(result.stderr.trim()).toMatch(
      /^Unable to update malformed\.json: Unexpected end of JSON input$/,
    );
    expect(readFileSync(bad, "utf8")).toBe('{"version":');
    expect(readFileSync(good, "utf8")).toBe("v3.4.5\n");
  });

  // @link https://github.com/joemaller/version-everything/issues/60
  test("Without a package.json the CLI fails with a clear error", () => {
    const file = path.join(dir, "file.txt");
    writeFileSync(file, "Version: 1.2.3\n");
    unlinkSync(path.join(dir, "package.json"));

    const result = runCli(["--dry-run", "file.txt"]);

    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(/No package\.json found/);
    expect(readFileSync(file, "utf8")).toBe("Version: 1.2.3\n");
  });
});
