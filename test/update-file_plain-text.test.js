// @ts-check

import fs from "fs-extra";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import updateFile from "../app/update-file.js";
import tmpFixture from "./lib/tmp-fixture.js";

const newVersion = "3.14.1592";
const cwd = process.cwd();
const fixtureDir = "./test/fixtures";

const consoleLog = console.log;

// ref https://github.com/mochajs/mocha/wiki/Mess-with-globals
const cleanup = () => {
  console.log = consoleLog;
};

beforeEach(() => {
  const tmpFix = tmpFixture(fixtureDir);
  process.chdir(tmpFix);
});

afterEach(() => {
  process.chdir(cwd);
  cleanup();
});

describe("plain text files", () => {
  test("should report the previous version (css block comment)", async () => {
    const file = "file.css";
    const result = await updateFile(file, newVersion, { quiet: true });
    expect(result).toHaveProperty("oldVersion");
    expect(result.oldVersion).not.toEqual(newVersion);
  });

  test("should increment a plain text file (css block comment)", async () => {
    const file = "file.css";
    const regex = new RegExp(
      "^\\s*(?:\\/\\/|#|\\*)*\\s*Version: " + newVersion.replace(/\./g, "\\."),
      "im",
    );
    await updateFile(file, newVersion, { quiet: true });
    const newFile = await fs.readFile(file, "utf8");
    // console.log({ newFile });
    expect(newFile).toMatch(regex);
  });

  test("should increment a v0.0.0 style version at the end of a line in a plain text file (css block comment)", async () => {
    const file = "file.css";
    // const regex = new RegExp(
    //   "v" + newVersion.replace(/\./g, "\\.") + "$",
    //   "gim",
    // );

    await updateFile(file, newVersion, { quiet: true }).catch((err) =>
      expect(err).toBeFalsy(),
    );
    const data = await fs.readFile(file, "utf8");
    expect(data.toString()).toMatch(`v${newVersion}`);
  });

  test("should report the previous version (php docblock comment)", async () => {
    const file = "file.php";
    const result = await updateFile(file, newVersion, { quiet: true }).catch(
      (err) => expect(err).toBeFalsy(),
    );

    expect(result).toHaveProperty("oldVersion");
  });

  test("should increment a plain text file (php docblock comment)", async () => {
    const file = "file.php";
    const regex = new RegExp(
      "^\\s*(?:\\/\\/|#|\\*)*\\s*Version: " + newVersion.replace(/\./g, "\\."),
      "im",
    );
    await updateFile(file, newVersion, { quiet: true }).catch((err) =>
      expect(err).toBeFalsy(),
    );

    const data = await fs.readFile(file);
    expect(data.toString()).toMatch(regex);
  });

  test("should update php docblock version tag, preserving prefixes and comments", async () => {
    const file = "php-docblock-version-tag.php";
    const result = await updateFile(file, newVersion, { quiet: true });
    const actual = (await fs.readFile(file)).toString();
    expect(result.data).not.toMatch(result.oldVersion);
    expect(actual).toMatch(new RegExp(`GIT:\\s+${newVersion}`, "gim"));
    expect(actual).toMatch(new RegExp(`@version\\s+${newVersion}`, "gim"));
    expect(actual).toMatch("Version tag description with Git prefix");
  });

  test("should report the previous version (markdown heading)", async () => {
    const file = "file.md";
    const result = await updateFile(file, newVersion, { quiet: true }).catch(
      (err) => expect(err).toBeFalsy(),
    );

    expect(result).toHaveProperty("oldVersion");
  });

  test("should increment a plain text file (markdown heading)", async () => {
    const file = "file.md";
    const regex = new RegExp(
      "^\\s*(?:\\/\\/|#|\\*)*\\s*Version: " + newVersion.replace(/\./g, "\\."),
      "im",
    );
    await updateFile(file, newVersion, { quiet: true }).catch((err) =>
      expect(err).toBeFalsy(),
    );
    const data = await fs.readFile(file);
    expect(data.toString()).toMatch(regex);
  });

  test("should increment a plain text version with trailing spaces (markdown)", async () => {
    const file = "file-trailing-space.md";
    const regex = new RegExp(
      "Version: " + newVersion.replace(/\./g, "\\.") + "\\s+$",
      "im",
    );
    const { data, oldVersion } = await updateFile(file, newVersion, {
      quiet: true,
    });

    expect(data).toMatch(regex);
    expect(oldVersion).not.toEqual(newVersion);
  });

  // Each expected output is the input with only `1.0.0` replaced, so the
  // opener, closer and all other surrounding text must be preserved exactly.
  test.each([
    ["single-line CSS block comment", "/* Version: 1.0.0 */\n"],
    ["CSS docblock opener", "/** Version: 1.0.0 */\n"],
    ["CSS block opener without a closer", "/* Version: 1.0.0\n"],
    ["CSS block closer without an opener", "Version: 1.0.0 */\n"],
    ["CSS block comment without spaces", "/*Version:1.0.0*/\n"],
    [
      "CSS block comment without a space before the closer",
      "/* Version: 1.0.0*/\n",
    ],
    ["lowercase CSS block comment", "/* version: 1.0.0 */\n"],
    [
      "indented CSS block comment with trailing spaces",
      "  /* Version: 1.0.0 */  \n",
    ],
    ["Version without a colon in a CSS block comment", "/* Version 1.0.0 */\n"],
    ["bare Version line", "Version: 1.0.0\n"],
    ["docblock Version line", " * Version: 1.0.0\n"],
    ["line comment Version", "// Version: 1.0.0\n"],
    ["hash comment Version", "# Version: 1.0.0\n"],
    ["markdown heading Version", "### Version: 1.0.0\n"],
    [
      "Version line inside a multi-line CSS block comment",
      "/*\nVersion: 1.0.0\n*/\n",
    ],
  ])("should update a %s as plain text", async (_label, input) => {
    const file = "case.css";
    await fs.writeFile(file, input, "utf8");
    const result = await updateFile(file, newVersion, { quiet: true });
    expect(result.oldVersion).toBe("1.0.0");
    expect(await fs.readFile(file, "utf8")).toBe(
      input.replace("1.0.0", newVersion),
    );
  });

  test.each([
    ["trailing text after the closer", "Version: 1.0.0 */ extra\n"],
    ["trailing text after a CSS block comment", "/* Version: 1.0.0 */ extra\n"],
    ["trailing text after the version", "Version: 1.0.0 extra\n"],
    ["trailing text before the closer", "/* Version: 1.0.0 extra */\n"],
    ["a lone star after the version", "Version: 1.0.0 *\n"],
    ["a lone slash after the version", "Version: 1.0.0 /\n"],
    ["a spaced closer", "Version: 1.0.0 * /\n"],
    ["a second closer", "Version: 1.0.0 */ */\n"],
    ["text before the CSS block opener", "x /* Version: 1.0.0 */\n"],
    [
      "a second CSS block comment on the same line",
      "/* Version: 1.0.0 */ /* Version: 9.9.9 */\n",
    ],
    ["a different label in a CSS block comment", "/* NotVersion: 1.0.0 */\n"],
  ])("should leave a version with %s unchanged", async (_label, input) => {
    const file = "case.css";
    await fs.writeFile(file, input, "utf8");
    const result = await updateFile(file, newVersion, { quiet: true });
    expect(result).toBe(undefined);
    expect(await fs.readFile(file, "utf8")).toBe(input);
  });

  /**
   * A shorter version must not match as the start of a longer one.
   * @link https://github.com/joemaller/version-everything/issues/54
   */
  test.each([
    [
      "shorter version first",
      " * @version 1.0.1\n * @version 1.0.10\n",
      "1.0.1",
    ],
    [
      "longer version first",
      " * @version 1.0.10\n * @version 1.0.1\n",
      "1.0.10",
    ],
    [
      "release before its prerelease",
      " * @version 1.0.0\n * @version 1.0.0-rc.1\n",
      "1.0.0",
    ],
    [
      "prerelease before its release",
      " * @version 1.0.0-rc.1\n * @version 1.0.0\n",
      "1.0.0-rc.1",
    ],
  ])(
    "should replace whole phpdoc @version tags, %s",
    async (_label, input, oldVersion) => {
      const file = "case.php";
      await fs.writeFile(file, input, "utf8");
      const result = await updateFile(file, newVersion, { quiet: true });
      expect(result.oldVersion).toBe(oldVersion);
      expect(await fs.readFile(file, "utf8")).toBe(
        ` * @version ${newVersion}\n * @version ${newVersion}\n`,
      );
    },
  );
});
