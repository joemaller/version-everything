// @ts-check

import os from "node:os";
import path from "node:path";
import fs from "fs-extra";
import { readPackageUp } from "read-package-up";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import log from "../app/lib/log-init.js";
import { EMPTY_PREFIX_WARNING } from "../app/lib/normalize-prefixes.js";
import updateFile from "../app/update-file.js";
import versionEverything from "../index.js";

/**
 * utility vars for checking arguments sent to updateFile
 */
/** @type {any} */
let options = null;
let newVersion = "";

/**
 * Set up mocks for  updateFile, logInit (console.log)
 */
vi.mock("../app/update-file.js", () => ({
  default: vi.fn((_f, v, o) => {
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
    const { packageJson: pkg } =
      /** @type {import("read-package-up").ReadResult} */ (
        await readPackageUp({ normalize: false })
      );
    const files = ["fake.js", "fake2.json"];
    await versionEverything({ files });
    expect(newVersion).toEqual(pkg.version);
    expect(updateFile).toHaveBeenCalledTimes(files.length);
    expect(log).toHaveBeenCalled();
    expect(consoleMock).toHaveBeenCalledWith(
      `Current version is "${pkg.version}"`,
    );
  });

  test("manually specify version string", async () => {
    const version = "11.22.33";
    const files = ["version.json"];
    await versionEverything({ files, version });
    expect(newVersion).toEqual(version);
    expect(consoleMock).toHaveBeenCalledWith(`Current version is "${version}"`);
  });

  /**
   * No package.json up-tree (#60): an explicit version makes the call
   * usable; without one it rejects with a clear Error, not a TypeError.
   */
  describe("without a package.json (#60)", () => {
    const cwd = process.cwd();
    /** @type {string} */
    let dir;
    beforeEach(async () => {
      dir = await fs.mkdtemp(path.join(os.tmpdir(), "ve-nopkg-"));
      process.chdir(dir);
    });
    afterEach(async () => {
      process.chdir(cwd);
      await fs.remove(dir);
    });

    test("explicit version argument works in a directory with no package.json", async () => {
      await fs.writeJson(path.join(dir, ".version-everythingrc.json"), {
        files: ["a.txt"],
      });
      await versionEverything({ version: "2.0.0" });
      expect(newVersion).toEqual("2.0.0");
      expect(updateFile).toHaveBeenCalledWith(
        "a.txt",
        "2.0.0",
        expect.anything(),
      );
    });

    test("config file version works in a directory with no package.json", async () => {
      await fs.writeJson(path.join(dir, ".version-everythingrc.json"), {
        files: ["a.txt"],
        version: "3.0.0",
      });
      await versionEverything({});
      expect(newVersion).toEqual("3.0.0");
    });

    test("no package.json and no version rejects with a clear error", async () => {
      await expect(versionEverything({ files: ["a.txt"] })).rejects.toThrow(
        /No package\.json found and no explicit version/,
      );
    });
  });

  test("config version does not override a package.json version (#60)", async () => {
    const packageJson = "./test/fixtures/cosmiconfig-version/package.json";
    await versionEverything({ packageJson });
    expect(newVersion).toEqual("2.3.4");
  });

  test("config version is ignored when a package.json has no version (#60)", async () => {
    const packageJson =
      "./test/fixtures/cosmiconfig-version-no-package-version/package.json";
    await expect(versionEverything({ packageJson })).rejects.toThrow(
      new Error("No valid SemVer version string found."),
    );
  });

  test("Remap Prefix to Prefixes", async () => {
    const files = ["README.md"];
    const prefix = ["namespace/img:"];
    await versionEverything({ files, prefix });
    expect(options).toHaveProperty("prefixes");
  });

  test("convert string prefix to array", async () => {
    const files = ["README.md"];
    const prefix = "namespace/img:";
    await versionEverything({ files, prefix });
    expect(options).toHaveProperty("prefixes", [prefix]);
  });

  test("convert string prefixes to array", async () => {
    const files = ["README.md"];
    const prefixes = "namespace/img:";
    await versionEverything({ files, prefixes });
    expect(options).toHaveProperty("prefixes", [prefixes]);
  });

  test("merge prefix and prefixes (strings)", async () => {
    const files = ["README.md"];
    const prefix = "prefix1:";
    const prefixes = "prefix2:";
    await versionEverything({ files, prefix, prefixes });
    expect(options.prefixes.sort()).toEqual([prefix, prefixes].sort());
  });

  test("merge prefix and prefixes (arrays)", async () => {
    const files = ["README.md"];
    const prefix = ["prefix1:"];
    const prefixes = ["prefix2:"];
    await versionEverything({ files, prefix, prefixes });
    expect(options.prefixes.sort()).toEqual([...prefix, ...prefixes].sort());
  });

  test("merge prefix and prefixes (mixed)", async () => {
    const files = ["README.md"];
    const prefix = "prefix1:";
    const prefixes = ["prefix2:"];
    await versionEverything({ files, prefix, prefixes });
    expect(options.prefixes.sort()).toEqual([prefix, ...prefixes].sort());
  });

  test("wrap a bare regexp prefix", async () => {
    const files = ["README.md"];
    const prefix = /namespace\/img:/;
    await versionEverything({ files, prefix });
    expect(options.prefixes).toEqual([prefix]);
    expect(options.prefix).toBeUndefined();
  });

  test("wrap a bare regexp prefixes value", async () => {
    const files = ["README.md"];
    const prefixes = /namespace\/img:/;
    await versionEverything({ files, prefixes });
    expect(options.prefixes).toEqual([prefixes]);
  });

  test.each([
    ["string prefix", { prefix: "" }],
    ["string prefixes", { prefixes: "" }],
    ["array prefix", { prefix: [""] }],
    ["array prefixes", { prefixes: [""] }],
  ])("drop empty %s", async (_label, input) => {
    await versionEverything({ files: ["README.md"], ...input });
    expect(options.prefixes).toEqual([]);
    expect(options.prefix).toBeUndefined();
    expect(consoleMock).toHaveBeenCalledWith(EMPTY_PREFIX_WARNING);
  });

  test("drop empty entries and keep real prefixes in order", async () => {
    const files = ["README.md"];
    await versionEverything({
      files,
      prefix: ["", "prefix1:"],
      prefixes: ["prefix2:", /(?:)/, " "],
    });
    expect(options.prefixes).toEqual(["prefix1:", "prefix2:", " "]);
    const warnings = consoleMock.mock.calls.filter(
      (call) => call[0] === EMPTY_PREFIX_WARNING,
    );
    expect(warnings).toHaveLength(1);
  });

  /**
   * Prefixes passed as arguments (CLI or API) replace config file prefixes.
   * @link https://github.com/joemaller/version-everything/issues/64
   */
  describe("Argument prefixes replace config prefixes (#64)", () => {
    const withPrefix = "./test/fixtures/cosmiconfig-prefix/package.json";
    const withPrefixes = "./test/fixtures/cosmiconfig-prefixes/package.json";

    test.each([
      ["prefix", withPrefix, ["config-prefix:"]],
      ["prefixes", withPrefixes, ["config-prefixes:"]],
    ])(
      "config `%s` is used when no argument prefixes are given",
      async (_key, packageJson, expected) => {
        await versionEverything({ packageJson });
        expect(options.prefixes).toEqual(expected);
      },
    );

    test.each([
      ["prefix", "prefixes", withPrefix, { prefixes: ["cli:"] }],
      ["prefix", "prefix", withPrefix, { prefix: "cli:" }],
      ["prefixes", "prefix", withPrefixes, { prefix: "cli:" }],
      ["prefixes", "prefixes", withPrefixes, { prefixes: ["cli:"] }],
    ])(
      "config `%s` is replaced by argument `%s`",
      async (_configKey, _argKey, packageJson, args) => {
        await versionEverything({ packageJson, ...args });
        expect(options.prefixes).toEqual(["cli:"]);
      },
    );

    test.each([
      ["prefix", "prefixes", withPrefix, ["config-prefix:"]],
      ["prefixes", "prefixes", withPrefixes, ["config-prefixes:"]],
      ["prefixes", "prefix", withPrefixes, ["config-prefixes:"]],
    ])(
      "config `%s` is kept when argument `%s` is only empty strings",
      async (_configKey, argKey, packageJson, expected) => {
        await versionEverything({ packageJson, [argKey]: [""] });
        expect(options.prefixes).toEqual(expected);
      },
    );
  });

  test("no files", async () => {
    await versionEverything();
    expect(updateFile).not.toHaveBeenCalled();
  });

  test("specify package.json file", async () => {
    const files = ["README.md"];
    const packageJson = "./test/fixtures/package-empty/package.json";
    const pkg = await fs.readJson(packageJson);
    await versionEverything({ packageJson, files });
    expect(newVersion).toEqual(pkg.version);
    expect(pkg).toHaveProperty("version");
  });

  test("Missing Version", async () => {
    const files = ["README.md"];
    const packageJson = "./test/fixtures/package-missing/not-package.json";
    await expect(versionEverything({ packageJson, files })).rejects.toThrow();
  });

  test("No SemVer version string (null version, no package version)", async () => {
    const files = ["README.md"];
    const version = null;
    const packageJson = "./test/fixtures/package-no-version/package.json";
    await expect(
      // @ts-expect-error intentionally passes a null version
      versionEverything({ packageJson, files, version }),
    ).rejects.toThrow(new Error("No valid SemVer version string found."));
  });

  test("Invalid SemVer version string (args)", async () => {
    const files = ["README.md"];
    const version = "1.2.3.4.5.6";
    const packageJson = "./test/fixtures/package-empty/package.json";
    await expect(
      versionEverything({ packageJson, files, version }),
    ).rejects.toThrow(new Error("No valid SemVer version string found."));
  });

  test("Invalid SemVer version string (package)", async () => {
    const files = ["README.md"];
    const packageJson = "./test/fixtures/package-invalid-version/package.json";
    await expect(versionEverything({ packageJson, files })).rejects.toThrow(
      new Error("No valid SemVer version string found."),
    );
  });

  test("Config file exporting a bare array is used as files (#3)", async () => {
    const packageJson = "./test/fixtures/cosmiconfig-array/package.json";
    await versionEverything({ packageJson });
    expect(updateFile).toHaveBeenCalledTimes(2);
    expect(updateFile).toHaveBeenCalledWith(
      "testfile.php",
      "4.5.6",
      expect.anything(),
    );
  });

  test("Config file with ESM export default is used as config (#57)", async () => {
    const packageJson = "./test/fixtures/cosmiconfig-esm/package.json";
    await versionEverything({ packageJson });
    expect(updateFile).toHaveBeenCalledTimes(1);
    expect(updateFile).toHaveBeenCalledWith(
      "esmfile.txt",
      "5.4.33",
      expect.anything(),
    );
  });

  test("Config file with .mjs extension is used as config (#57)", async () => {
    const packageJson = "./test/fixtures/cosmiconfig-mjs/package.json";
    await versionEverything({ packageJson });
    expect(updateFile).toHaveBeenCalledTimes(1);
    expect(updateFile).toHaveBeenCalledWith(
      "mjsfile.txt",
      "5.4.33",
      expect.anything(),
    );
  });

  test("Config file which fails to load rejects", async () => {
    const packageJson = "./test/fixtures/cosmiconfig-load-error/package.json";
    await expect(versionEverything({ packageJson })).rejects.toThrow(
      "Config fixture failed to load",
    );
    expect(updateFile).not.toHaveBeenCalled();
  });

  test("Warn when there are no files to version (#3)", async () => {
    await versionEverything({});
    expect(updateFile).not.toHaveBeenCalled();
    expect(consoleMock).toHaveBeenCalledWith(
      expect.stringContaining("No files to version"),
    );
  });

  test("Warn with the config file path when it specifies no files", async () => {
    const packageJson = "./test/fixtures/cosmiconfig-no-files/package.json";
    await versionEverything({ packageJson });
    expect(updateFile).not.toHaveBeenCalled();
    expect(consoleMock).toHaveBeenCalledWith(
      expect.stringContaining("version-everything.config.js, or files"),
    );
  });

  test("Expand globs in files (#34)", async () => {
    const cwd = process.cwd();
    process.chdir("./test/fixtures/glob");
    try {
      await versionEverything({
        version: "1.0.0",
        files: ["**/block.json", "readme.txt"],
      });
    } finally {
      process.chdir(cwd);
    }
    const calledWith = vi.mocked(updateFile).mock.calls.map((c) => c[0]);
    expect(calledWith).toEqual(["a/block.json", "b/block.json", "readme.txt"]);
  });

  test("Warn when a glob matches nothing (#34)", async () => {
    await versionEverything({ files: ["no-such-dir/**/*.json"] });
    expect(updateFile).not.toHaveBeenCalled();
    expect(consoleMock).toHaveBeenCalledWith(
      expect.stringContaining('No files matched "no-such-dir/**/*.json"'),
    );
  });

  /**
   * Deduplicate expanded paths by resolved path while keeping the first
   * original spelling.
   * @link https://github.com/joemaller/version-everything/issues/66
   */
  describe("Deduplicate file paths (#66)", () => {
    test("skips duplicate exact filenames", async () => {
      await versionEverything({
        version: "1.0.0",
        files: ["fake.js", "fake.js"],
      });
      expect(updateFile).toHaveBeenCalledTimes(1);
      expect(updateFile).toHaveBeenCalledWith(
        "fake.js",
        "1.0.0",
        expect.anything(),
      );
    });

    test("skips different path spellings pointing to the same file", async () => {
      await versionEverything({
        version: "1.0.0",
        files: ["fake.js", "./fake.js", path.resolve("fake.js")],
      });
      expect(updateFile).toHaveBeenCalledTimes(1);
      expect(updateFile).toHaveBeenCalledWith(
        "fake.js",
        "1.0.0",
        expect.anything(),
      );
    });

    test("deduplicates overlapping glob matches and explicit paths", async () => {
      const cwd = process.cwd();
      process.chdir("./test/fixtures/glob");
      try {
        await versionEverything({
          version: "1.0.0",
          files: ["**/block.json", "a/block.json"],
        });
      } finally {
        process.chdir(cwd);
      }
      const calledWith = vi.mocked(updateFile).mock.calls.map((c) => c[0]);
      expect(calledWith).toEqual([
        path.join("a", "block.json"),
        path.join("b", "block.json"),
      ]);
    });
  });

  test("Run normally when args is true", async () => {
    // @ts-expect-error intentionally passes true (runtime treats it as empty args)
    await versionEverything(true);
    expect(log).toHaveBeenCalled();
  });
});
