// @ts-check

import { resolve } from "node:path";
import fs from "fs-extra";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import versionEverything from "../index.js";
import tmpFixture from "./lib/tmp-fixture.js";

/**
 * versionEverything with the real updateFile, for files that can't be read.
 * test/index.test.js mocks updateFile, so it can't cover this.
 * @link https://github.com/joemaller/version-everything/issues/86
 */

const version = "3.14.1592";
const cwd = process.cwd();

beforeEach(() => {
  process.chdir(tmpFixture("./test/fixtures"));
});

afterEach(() => {
  vi.restoreAllMocks();
  process.chdir(cwd);
});

describe("Duplicate file paths (#66)", () => {
  test("Writes each file once and returns results in first-seen order", async () => {
    const before = await fs.readFile("file.md", "utf8");
    const write = vi.spyOn(fs, "writeFile");
    const results = await versionEverything({
      version,
      quiet: true,
      files: [
        "file.md",
        "Dockerfile",
        "file.md",
        "./file.md",
        resolve("file.md"),
        "fil?.md",
        "file.m?",
      ],
    });

    expect(write).toHaveBeenCalledTimes(2);
    expect(results).toMatchObject([
      { oldVersion: "5.6.7" },
      { oldVersion: "1.2.3" },
    ]);
    expect(await fs.readFile("file.md", "utf8")).toBe(
      before.replace("5.6.7", version),
    );
  });

  test("Reports the first spelling of a missing file alongside other errors", async () => {
    await expect(
      versionEverything({
        version,
        quiet: true,
        // @ts-expect-error invalid entries should still reach updateFile
        files: ["./missing.txt", null, "missing.txt"],
      }),
    ).rejects.toMatchObject({
      errors: [
        { code: "ENOENT", path: "./missing.txt" },
        { message: "A file argument is required." },
      ],
    });
  });
});

describe("Files that can't be read (#86)", () => {
  test("Resolves with the per-file results in file order", async () => {
    const results = await versionEverything({
      version,
      quiet: true,
      files: ["file.json", "file.md"],
    });
    expect(results).toMatchObject([
      { oldVersion: "44.33.22" },
      { oldVersion: "5.6.7" },
    ]);
  });

  test("Rejects with the original error when one listed file is missing", async () => {
    await expect(
      versionEverything({
        version,
        quiet: true,
        files: ["file.json", "no-such-file.txt"],
      }),
    ).rejects.toThrow(/^ENOENT: .*'no-such-file\.txt'$/);
  });

  test("Other files are updated before the Promise rejects", async () => {
    const before = {
      docker: await fs.readFile("Dockerfile", "utf8"),
      md: await fs.readFile("file.md", "utf8"),
    };

    // Slow the writes down so they would still be pending if the Promise
    // rejected as soon as the missing file failed.
    const realWriteFile = fs.writeFile;
    vi.spyOn(fs, "writeFile").mockImplementation(
      /** @type {any} */ (
        async (/** @type {any[]} */ ...args) => {
          await new Promise((resolve) => setTimeout(resolve, 50));
          // @ts-expect-error spread of a loosely typed argument list
          return realWriteFile(...args);
        }
      ),
    );

    await expect(
      versionEverything({
        version,
        quiet: true,
        files: ["Dockerfile", "no-such-file.txt", "file.md"],
      }),
    ).rejects.toThrow(/ENOENT/);

    expect(await fs.readFile("Dockerfile", "utf8")).toBe(
      before.docker.replace("1.2.3", version),
    );
    expect(await fs.readFile("file.md", "utf8")).toBe(
      before.md.replace("5.6.7", version),
    );
  });

  // @link https://github.com/joemaller/version-everything/issues/65
  test("Rejects with the file's name when a file can't be parsed", async () => {
    await fs.writeFile("malformed.json", '{"version":');
    await expect(
      versionEverything({
        version,
        quiet: true,
        files: ["file.json", "malformed.json"],
      }),
    ).rejects.toThrow(/^Unable to update malformed\.json: /);
  });

  test("Rejects with an AggregateError naming every file that failed", async () => {
    const result = versionEverything({
      version,
      quiet: true,
      files: ["missing-one.txt", "file.json", "missing-two.json"],
    });
    await expect(result).rejects.toThrow(AggregateError);

    const err = await result.catch((/** @type {any} */ e) => e);
    const lines = err.message.split("\n");
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatch(/^ENOENT: .*'missing-one\.txt'$/);
    expect(lines[1]).toMatch(/^ENOENT: .*'missing-two\.json'$/);
    expect(err.errors).toHaveLength(2);
    expect(err.errors[0].code).toBe("ENOENT");
    expect(err.errors[0].path).toBe("missing-one.txt");
    expect(err.errors[1].path).toBe("missing-two.json");
  });
});
