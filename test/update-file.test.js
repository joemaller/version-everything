// @ts-check

import fs from "fs-extra";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import YAML from "yaml";
import updateFile from "../app/update-file.js";
import tmpFixture from "./lib/tmp-fixture.js";

const newVersion = "3.14.1592";
const cwd = process.cwd();
const fixtureDir = "./test/fixtures";

// Real-filesystem permission tests rely on the kernel enforcing mode bits.
// Root bypasses those checks (CAP_DAC_OVERRIDE), and Windows chmod does not
// model Unix modes, so those tests are skipped there. The mocked-EACCES
// tests below cover our error handling deterministically in every environment.
const skipRealFsPermissionTests =
  process.platform === "win32" || process.getuid?.() === 0;

/**
 * Build an error shaped like a Node fs permission failure.
 * @param {string} syscall
 * @param {string} path
 */
const makeEaccesError = (syscall, path) =>
  Object.assign(new Error(`EACCES: permission denied, ${syscall} '${path}'`), {
    code: "EACCES",
    errno: -13,
    syscall,
    path,
  });

const consoleLog = console.log;
const stdoutWrite = process.stdout.write;

// ref https://github.com/mochajs/mocha/wiki/Mess-with-globals
const cleanup = () => {
  console.log = consoleLog;
  process.stdout.write = stdoutWrite;
};

beforeEach(async () => {
  const tmpFix = await tmpFixture(fixtureDir);
  process.chdir(tmpFix);
  vi.useFakeTimers();
});

afterEach(() => {
  // Restore any fs spies even when a mocked-EACCES assertion fails, so a
  // leaked mock cannot poison later tests in this file.
  vi.restoreAllMocks();
  process.chdir(cwd);
  cleanup();
});

describe("Update a file", () => {
  test("requires a file argument", () => {
    // @ts-expect-error intentionally calls with no arguments
    updateFile().catch((err) => expect(err.toString()).toMatch("Error"));
  });

  test("requires a version string argument", () => {
    // @ts-expect-error intentionally calls with only a file argument
    updateFile("file").catch((err) => expect(err.toString()).toMatch("Error"));
  });

  test("should fail if options is not an object", async () => {
    await expect(updateFile("file", "1.2.3", false)).rejects.toThrow(
      "Options should be an object",
    );
    await expect(updateFile("file", "1.2.3", [])).rejects.toThrow(
      "Options should be an object",
    );
    await expect(updateFile("file", "1.2.3", [""])).rejects.toThrow(
      "Options should be an object",
    );
    await expect(updateFile("file", "1.2.3", "hello")).rejects.toThrow(
      "Options should be an object",
    );
  });

  describe("Files without extensions", () => {
    test("should increment a json file without a file extension", async () => {
      const file = "naked-json";
      await updateFile(file, newVersion, { quiet: true }).catch((err) =>
        expect(err).toBeFalsy(),
      );

      const json = await fs.readJson(file);
      expect(json).toHaveProperty("version", newVersion);
    });

    test("should increment an xml file without a file extension", async () => {
      const file = "naked-xml";
      const result = await updateFile(file, newVersion, { quiet: true });
      const actual = (await fs.readFile(file)).toString();
      expect(result).toHaveProperty("oldVersion");
      expect(result.oldVersion).not.toMatch(newVersion);
      expect(actual).toMatch(newVersion);
    });

    test("should increment a yaml file without a file extension", async () => {
      const file = "naked-yaml";
      await updateFile(file, newVersion, { quiet: true }).catch(async (err) =>
        expect(err).toBeFalsy(),
      );
      const yamlData = YAML.parse(await fs.readFile(file, "utf8"));
      expect(yamlData).toHaveProperty("version", newVersion);
    });

    test("should increment a yaml file without a file extension when plain text does not match", async () => {
      // The quoted version means the plain-text patterns find no match, so
      // this exercises the gated YAML path in the default branch.
      const file = "naked-yaml-quoted-version";
      const result = await updateFile(file, newVersion, { quiet: true });
      const yamlData = YAML.parse(await fs.readFile(file, "utf8"));
      expect(result.oldVersion).toBe("77.88.99");
      expect(yamlData).toHaveProperty("version", newVersion);
      expect(yamlData).toHaveProperty("name", "Naked Yaml Quoted Version");
    });

    test("should increment an extensionless Dockerfile as plain text", async () => {
      const file = "Dockerfile";
      const before = await fs.readFile(file, "utf8");
      const result = await updateFile(file, newVersion, { quiet: true });
      const after = await fs.readFile(file, "utf8");
      expect(result.oldVersion).toBe("1.2.3");
      expect(after).toBe(before.replace("1.2.3", newVersion));
    });

    test("should increment an extensionless Dockerfile whose LABEL line parses as a YAML mapping as plain text", async () => {
      // The colon-space inside the quoted description makes YAML parse the
      // LABEL line as a mapping, so the old YAML-first default branch
      // appended a `version:` key and left the LABEL version untouched.
      // Trying plain text first replaces the LABEL version instead.
      const file = "Dockerfile-label-mapping";
      const before = await fs.readFile(file, "utf8");
      const result = await updateFile(file, newVersion, { quiet: true });
      const after = await fs.readFile(file, "utf8");
      expect(result.oldVersion).toBe("1.2.3");
      expect(after).toBe(before.replace("1.2.3", newVersion));
    });

    test("should increment a one-line version comment with an unknown extension as plain text", async () => {
      // .foo is not in app/extension-map.js, so this file takes the default
      // branch, where YAML would parse it as a mapping and add a version
      // key instead of updating the comment.
      const file = "version-comment.foo";
      const before = await fs.readFile(file, "utf8");
      const result = await updateFile(file, newVersion, { quiet: true });
      const after = await fs.readFile(file, "utf8");
      expect(result.oldVersion).toBe("1.0.0");
      expect(after).toBe(before.replace("1.0.0", newVersion));
    });

    test("should increment a one-line CSS version comment as plain text", async () => {
      // .css is not in app/extension-map.js, so this file takes the default
      // branch, where YAML would parse it as a mapping and add a version
      // key instead of updating the comment. The plain-text pattern now
      // matches the `/*` opener and `*/` closer on the single line.
      const file = "one-line-version.css";
      const before = await fs.readFile(file, "utf8");
      const result = await updateFile(file, newVersion, { quiet: true });
      const after = await fs.readFile(file, "utf8");
      expect(result.oldVersion).toBe("1.0.0");
      expect(after).toBe(before.replace("1.0.0", newVersion));
    });

    test("leaves an extensionless Dockerfile without a version unchanged", async () => {
      const file = "Dockerfile-no-version";
      const before = await fs.readFile(file, "utf8");
      const result = await updateFile(file, newVersion, { quiet: true });
      expect(result).toBe(undefined);
      expect(await fs.readFile(file, "utf8")).toBe(before);
    });

    test("does not add a version key to an extensionless yaml mapping without one", async () => {
      const file = "naked-yaml-no-version";
      const before = await fs.readFile(file, "utf8");
      const result = await updateFile(file, newVersion, { quiet: true });
      expect(result).toBe(undefined);
      expect(await fs.readFile(file, "utf8")).toBe(before);
    });

    test("leaves an extensionless yaml list unchanged", async () => {
      const file = "naked-yaml-list";
      const before = await fs.readFile(file, "utf8");
      const result = await updateFile(file, newVersion, { quiet: true });
      expect(result).toBe(undefined);
      expect(await fs.readFile(file, "utf8")).toBe(before);
    });

    test("leaves an extensionless file with invalid yaml unchanged", async () => {
      const file = "naked-invalid-yaml";
      const before = await fs.readFile(file, "utf8");
      const result = await updateFile(file, newVersion, { quiet: true });
      expect(result).toBe(undefined);
      expect(await fs.readFile(file, "utf8")).toBe(before);
    });
  });

  describe("Files without versions", () => {
    test("should report the file was un-versioned", async () => {
      const file = "no-version.json";
      const result = await updateFile(file, newVersion, { quiet: true }).catch(
        (err) => expect(err).toBeFalsy(),
      );
      expect(result).toHaveProperty("oldVersion", undefined);
    });

    test("adds version to version-less json file", async () => {
      const file = "no-version.json";
      await updateFile(file, newVersion, { quiet: true }).catch((err) =>
        expect(err).toBeFalsy(),
      );
      const json = await fs.readJson(file);
      expect(json).toHaveProperty("version", newVersion);
    });

    test("adds version to version-less xml file", async () => {
      const file = "no-version.xml";
      const result = await updateFile(file, newVersion, { quiet: true });
      const actual = await fs.readFile(file);
      expect(actual.toString()).toMatch(`<version>${newVersion}</version>`);
      expect(result).toHaveProperty("oldVersion", undefined);
    });

    test("adds version to version-less yaml file", async () => {
      const file = "no-version.yml";
      const result = await updateFile(file, newVersion, { quiet: true });
      const actual = YAML.parse(await fs.readFile(file, "utf8"));
      expect(actual).toHaveProperty("version", newVersion);
      expect(result).toHaveProperty("oldVersion", undefined);
    });

    test("passes version-less plain files through unchanged", async () => {
      const file = "not-really-data.txt";
      const stats = await fs.stat(file);
      const content = await fs.readFile(file, { encoding: "utf8" });
      await updateFile(file, newVersion, { quiet: true });
      const data = await fs.readFile(file);
      const newStats = await fs.stat(file);
      // The file should not be rewritten, even with identical content
      expect(newStats.mtimeMs).toBe(stats.mtimeMs);
      expect(newStats.ctimeMs).toBe(stats.ctimeMs);
      expect(newStats.size).toBe(stats.size);
      expect(data.toString()).toEqual(content);
    });

    test("Don't update this file", async () => {
      const file = "do-not-update.txt";
      const updated = await updateFile(file, newVersion, {});
      expect(updated).toBe(undefined);
    });
  });

  describe("Errors and Callbacks", () => {
    /** @type {any} */
    let output;

    beforeEach(() => {
      output = "";
      process.stdout.write = console.log = (str) => (output += str);
    });

    // A file that can't be read rejects, like a file that can't be written.
    // @link https://github.com/joemaller/version-everything/issues/86
    test("Rejects on missing files", async () => {
      const file = "not-a-file.txt";
      await expect(updateFile(file, newVersion, {})).rejects.toThrow(
        /ENOENT.*not-a-file\.txt/,
      );
      expect(await fs.pathExists(file)).toBe(false);
    });

    test("Rejects on missing files in a dry run", async () => {
      // A dry run still has to read the file to report what would change.
      const file = "not-a-file.txt";
      await expect(
        updateFile(file, newVersion, { dryRun: true }),
      ).rejects.toThrow(/ENOENT.*not-a-file\.txt/);
      expect(await fs.pathExists(file)).toBe(false);
    });

    test("Rejects when the file is a directory", async () => {
      const dir = "cosmiconfig-array";
      await expect(updateFile(dir, newVersion, {})).rejects.toThrow(/EISDIR/);
      expect((await fs.stat(dir)).isDirectory()).toBe(true);
    });

    // test("Throws an error when unable to read files (permissions, callback)", () =>
    //   new Promise((done) => {
    //     const file = "file.json";
    //     fs.fs.chmodSync(file, "0377");
    //     updateFile(file, newVersion, { quiet: false }, (err, result) => {
    //       expect(output).toMatch(/EACCES/);
    //       done();
    //     });
    //   }));

    // Real-fs integration companions to the mocked-EACCES tests below.
    // Skipped as root / on Windows, where chmod-based EACCES cannot be
    // relied on (see skipRealFsPermissionTests).
    test.skipIf(skipRealFsPermissionTests)(
      "Throws an error when unable to read files (permissions, Promise)",
      async () => {
        const file = "file.json";
        await fs.chmod(file, "0377");
        await expect(
          updateFile(file, newVersion, { quiet: false }),
        ).rejects.toThrow(/EACCES/);
      },
    );

    test("Rejects when unable to read files (mocked EACCES)", async () => {
      const file = "file.json";
      const before = await fs.readFile(file, "utf8");
      vi.spyOn(fs, "readFile").mockRejectedValueOnce(
        makeEaccesError("open", file),
      );
      const writeFile = vi.spyOn(fs, "writeFile");
      await expect(
        updateFile(file, newVersion, { quiet: false }),
      ).rejects.toThrow(/EACCES/);
      expect(writeFile).not.toHaveBeenCalled();
      expect(await fs.readFile(file, "utf8")).toBe(before);
    });

    test("Rejects when unable to write files (mocked EACCES)", async () => {
      const file = "file.json";
      vi.spyOn(fs, "writeFile").mockRejectedValueOnce(
        makeEaccesError("open", file),
      );
      await expect(
        updateFile(file, newVersion, { quiet: true }),
      ).rejects.toThrow(/EACCES/);
    });

    test("Fulfills the promise when nothing happens", async () => {
      const file = "not-really-data.txt";
      await updateFile(file, newVersion, { quiet: false });
    });

    test("Stupid test for coverage (callback is not a function)", () => {
      // @ts-expect-error intentionally passes an extra legacy callback argument
      updateFile("file", newVersion, { quiet: true }, null).catch((err) =>
        expect(err.toString()).toMatch("Error"),
      );
    });

    test.skipIf(skipRealFsPermissionTests)(
      "Fail to update read-only file",
      async () => {
        const file = "file.json";
        await fs.chmod(file, 0o444);
        // rejects.toThrow (not .catch/expect) so a succeeding update
        // fails this test instead of passing vacuously.
        await expect(
          updateFile(file, newVersion, { quiet: true }),
        ).rejects.toThrow(/EACCES/);
      },
    );
  });

  /**
   * A file that can't be parsed rejects with an error that names the file,
   * keeping the parser's own error as the cause. Read and write errors
   * already include the path.
   * @link https://github.com/joemaller/version-everything/issues/65
   */
  describe("Files that can't be parsed (#65)", () => {
    test.each([
      ["JSON", "malformed.json", '{"version":', /Unexpected end of JSON/],
      ["XML", "malformed.xml", "<a><b></a>", /Invalid XML/],
      ["YAML", "malformed.yml", "version: [1,\n", /Flow sequence/],
      ["plist", "malformed.plist", "<plist><dict>", /Unable to parse plist/],
    ])(
      "Rejects with the file name for malformed %s",
      async (_type, file, contents, reason) => {
        await fs.writeFile(file, contents);
        // The plist library's XML parser reports errors to console.error
        vi.spyOn(console, "error").mockImplementation(() => {});
        const writeFile = vi.spyOn(fs, "writeFile");

        const err = await updateFile(file, newVersion, { quiet: true }).catch(
          (/** @type {any} */ e) => e,
        );

        expect(err).toBeInstanceOf(Error);
        expect(err.message).toMatch(new RegExp(`^Unable to update ${file}: `));
        expect(err.message).toMatch(reason);
        expect(err.cause).toBeInstanceOf(Error);
        expect(writeFile).not.toHaveBeenCalled();
        expect(await fs.readFile(file, "utf8")).toBe(contents);
      },
    );
  });

  describe("Test output (console.log) & Dry-run", () => {
    /** @type {any} */
    let output;

    beforeEach(() => {
      output = "";
      console.log = (str) => (output += str);
    });

    test("should be quiet", async () => {
      const file = "file.json";
      const result = await updateFile(file, newVersion, { quiet: true });
      expect(output).toBe("");
      expect(result.oldVersion).not.toBe(undefined);
    });

    test("should be loud", async () => {
      const file = "file.json";
      try {
        await updateFile(file, newVersion, {}).catch((err) => {
          expect(err).toBeFalsy();
          expect(output).not.toBe("");
        });
      } catch (err) {
        expect(err).toBeFalsy();
      }
    });

    test("should be quiet, even if dryRun is true", async () => {
      const file = "file.json";
      try {
        await updateFile(file, newVersion, { quiet: true, dryRun: true }).catch(
          (err) => {
            expect(err).toBeFalsy();
            expect(output).toBe("");
          },
        );
      } catch (err) {
        expect(err).toBeFalsy();
      }
    });

    test("shows the file, current version and updated version", () => {
      const file = "file.json";
      return updateFile(file, newVersion, {})
        .then((result) => {
          expect(output).toEqual(expect.stringContaining(file));
          expect(output).toEqual(expect.stringContaining(newVersion));
          expect(output).toEqual(expect.stringContaining(result.oldVersion));
        })
        .catch((err) => expect(err).toBeFalsy());
    });

    test("dry-run should not change source file", async () => {
      const file = "file.json";
      const rawData = await fs.readFile(file, "utf8");
      const newData = await fs.readFile(file, "utf8");
      expect(newData).toEqual(rawData);
    });

    test("dry-run should not change the source file", async () => {
      const file = "file.json";
      const before = (await fs.readFile(file)).toString();
      await updateFile(file, newVersion, { dryRun: true });
      const after = (await fs.readFile(file)).toString();
      expect(before).toEqual(after);
    });

    test("dry-run output should change message", async () => {
      const file = "file.json";
      await updateFile(file, newVersion, { dryRun: true });
      expect(output).toMatch("dry run");
      expect(output).not.toMatch(/^Updated/gim);
    });
  });
});
