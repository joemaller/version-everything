// @ts-check

import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import fs from "fs-extra";

import { readPackageUp } from "read-package-up";

import versionEverything from "../index.js";
import updateFile from "../app/update-file.js";
import log from "../app/lib/log-init.js";
import { EMPTY_PREFIX_WARNING } from "../app/lib/normalize-prefixes.js";

/**
 * utility vars for checking arguments sent to updateFile
 */
let options = null;
let newVersion = "";

/**
 * Set up mocks for  updateFile, logInit (console.log)
 */
vi.mock("../app/update-file.js", () => ({
  default: vi.fn((f, v, o) => {
    newVersion = v;
    options = { ...o };
    // console.log("update-file mock", { f, v, o });
  }),
}));
const consoleMock = vi.fn();
vi.mock("../app/lib/log-init.js", () => ({
  default: vi.fn(() => consoleMock),
}));

describe("Index file tests", () => {
  beforeEach(async () => {
    newVersion = "";
    options = {};
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  test("get version from package.json", async () => {
    const { packageJson: pkg } = await readPackageUp({ normalize: false });
    const files = ["fake.js", "fake2.json"];
    versionEverything({ files });
    expect(newVersion).toEqual(pkg.version);
    expect(updateFile).toHaveBeenCalledTimes(files.length);
    expect(log).toHaveBeenCalled();
    expect(consoleMock).toHaveBeenCalledWith(
      `Current version is "${pkg.version}"`
    );
  });

  test("manually specify version string", () => {
    const version = "11.22.33";
    const files = ["version.json"];
    versionEverything({ files, version });
    expect(newVersion).toEqual(version);
  });

  test("Remap Prefix to Prefixes", () => {
    const files = ["README.md"];
    const prefix = ["namespace/img:"];
    versionEverything({ files, prefix });
    expect(options).toHaveProperty("prefixes");
  });

  test("convert string prefix to array", () => {
    const files = ["README.md"];
    const prefix = "namespace/img:";
    versionEverything({ files, prefix });
    expect(options).toHaveProperty("prefixes", [prefix]);
  });

  test("convert string prefixes to array", () => {
    const files = ["README.md"];
    const prefixes = "namespace/img:";
    versionEverything({ files, prefixes });
    expect(options).toHaveProperty("prefixes", [prefixes]);
  });

  test("merge prefix and prefixes (strings)", () => {
    const files = ["README.md"];
    const prefix = "prefix1:";
    const prefixes = "prefix2:";
    versionEverything({ files, prefix, prefixes });
    expect(options.prefixes.sort()).toEqual([prefix, prefixes].sort());
  });

  test("merge prefix and prefixes (arrays)", () => {
    const files = ["README.md"];
    const prefix = ["prefix1:"];
    const prefixes = ["prefix2:"];
    versionEverything({ files, prefix, prefixes });
    expect(options.prefixes.sort()).toEqual([...prefix, ...prefixes].sort());
  });

  test("merge prefix and prefixes (mixed)", () => {
    const files = ["README.md"];
    const prefix = "prefix1:";
    const prefixes = ["prefix2:"];
    versionEverything({ files, prefix, prefixes });
    expect(options.prefixes.sort()).toEqual([prefix, ...prefixes].sort());
  });

  test("wrap a bare regexp prefix", () => {
    const files = ["README.md"];
    const prefix = /namespace\/img:/;
    versionEverything({ files, prefix });
    expect(options.prefixes).toEqual([prefix]);
    expect(options.prefix).toBeUndefined();
  });

  test("wrap a bare regexp prefixes value", () => {
    const files = ["README.md"];
    const prefixes = /namespace\/img:/;
    versionEverything({ files, prefixes });
    expect(options.prefixes).toEqual([prefixes]);
  });

  test.each([
    ["string prefix", { prefix: "" }],
    ["string prefixes", { prefixes: "" }],
    ["array prefix", { prefix: [""] }],
    ["array prefixes", { prefixes: [""] }],
  ])("drop empty %s", (_label, input) => {
    versionEverything({ files: ["README.md"], ...input });
    expect(options.prefixes).toEqual([]);
    expect(options.prefix).toBeUndefined();
    expect(consoleMock).toHaveBeenCalledWith(EMPTY_PREFIX_WARNING);
  });

  test("drop empty entries and keep real prefixes in order", () => {
    const files = ["README.md"];
    versionEverything({
      files,
      prefix: ["", "prefix1:"],
      prefixes: ["prefix2:", new RegExp(""), " "],
    });
    expect(options.prefixes).toEqual(["prefix1:", "prefix2:", " "]);
    const warnings = consoleMock.mock.calls.filter(
      (call) => call[0] === EMPTY_PREFIX_WARNING,
    );
    expect(warnings).toHaveLength(1);
  });

  test("no files", () => {
    versionEverything();
    expect(updateFile).not.toHaveBeenCalled();
  });

  test("specify package.json file", async () => {
    const files = ["README.md"];
    const packageJson = "./test/fixtures/package-empty/package.json";
    const pkg = await fs.readJson(packageJson);
    versionEverything({ packageJson, files });
    expect(newVersion).toEqual(pkg.version);
    expect(pkg).toHaveProperty("version");
  });

  test("Missing Version", () => {
    const files = ["README.md"];
    const packageJson = "./test/fixtures/package-missing/not-package.json";
    expect(() => versionEverything({ packageJson, files })).toThrow();
  });

  test("Invalid SemVer version string (null)", () => {
    const files = ["README.md"];
    const version = "1.2.3.4.5.6";
    const packageJson = "./test/fixtures/package-empty/package.json";
    let caught;
    try {
      versionEverything({ packageJson, files, version });
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(Error);
    expect(caught).toMatchObject({
      message: "No valid SemVer version string found.",
    });
  });

  test("Invalid SemVer version string (args)", () => {
    const files = ["README.md"];
    const version = "1.2.3.4.5.6";
    const packageJson = "./test/fixtures/package-empty/package.json";
    let caught;
    try {
      versionEverything({ packageJson, files, version });
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(Error);
    expect(caught).toMatchObject({
      message: "No valid SemVer version string found.",
    });
  });

  test("Invalid SemVer version string (package)", () => {
    const files = ["README.md"];
    const packageJson = "./test/fixtures/package-invalid-version/package.json";
    let caught;
    try {
      versionEverything({ packageJson, files });
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(Error);
    expect(caught).toMatchObject({
      message: "No valid SemVer version string found.",
    });
  });

  test("Do nothing when args is false", () => {
    versionEverything(false);
    expect(log).not.toHaveBeenCalled();
  });

  test("Config file exporting a bare array is used as files (#3)", () => {
    const packageJson = "./test/fixtures/cosmiconfig-array/package.json";
    versionEverything({ packageJson });
    expect(updateFile).toHaveBeenCalledTimes(2);
    expect(updateFile).toHaveBeenCalledWith(
      "testfile.php",
      "4.5.6",
      expect.anything()
    );
  });

  test("Warn when there are no files to version (#3)", () => {
    versionEverything({});
    expect(updateFile).not.toHaveBeenCalled();
    expect(consoleMock).toHaveBeenCalledWith(
      expect.stringContaining("No files to version")
    );
  });

  test("Warn with the config file path when it specifies no files", () => {
    const packageJson = "./test/fixtures/cosmiconfig-no-files/package.json";
    versionEverything({ packageJson });
    expect(updateFile).not.toHaveBeenCalled();
    expect(consoleMock).toHaveBeenCalledWith(
      expect.stringContaining("version-everything.config.js, or files")
    );
  });

  test("Expand globs in files (#34)", () => {
    const cwd = process.cwd();
    process.chdir("./test/fixtures/glob");
    try {
      versionEverything({
        version: "1.0.0",
        files: ["**/block.json", "readme.txt"],
      });
    } finally {
      process.chdir(cwd);
    }
    const calledWith = vi.mocked(updateFile).mock.calls.map((c) => c[0]);
    expect(calledWith).toEqual(["a/block.json", "b/block.json", "readme.txt"]);
  });

  test("Warn when a glob matches nothing (#34)", () => {
    versionEverything({ files: ["no-such-dir/**/*.json"] });
    expect(updateFile).not.toHaveBeenCalled();
    expect(consoleMock).toHaveBeenCalledWith(
      expect.stringContaining('No files matched "no-such-dir/**/*.json"')
    );
  });

  test("Run normally when args is true", () => {
    versionEverything(true);
    expect(log).toHaveBeenCalled();
  });
});
