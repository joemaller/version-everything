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

describe("JSON files", () => {
  test("should report the previous version (json file)", async () => {
    const file = "file.json";
    let output = "";
    console.log = (str) => (output += str);

    const result = await updateFile(file, newVersion, { quiet: false });
    expect(result).toHaveProperty("oldVersion");
    expect(output).toMatch(newVersion);
    expect(output).toMatch(result.oldVersion);
  });

  test("should increment a json file", async () => {
    const file = "file.json";
    await updateFile(file, newVersion, { quiet: true }).catch((err) =>
      expect(err).toBeFalsy(),
    );
    const json = await fs.readJson(file);
    expect(json).toHaveProperty("version", newVersion);
  });

  test("should increment a json file, also using a replacer array", async () => {
    const file = "file.json";
    const replacer = ["title", "version"];
    await updateFile(file, newVersion, {
      json: { replacer: replacer },
      quiet: true,
    }).catch((err) => expect(err).toBeFalsy());
    const json = await fs.readJson(file);
    expect(json).toHaveProperty("version", newVersion);
    expect(json).toHaveProperty("title");
    expect(json).not.toHaveProperty("double_me");
  });

  test("should increment a json file, also using a replacer function", async () => {
    const file = "file.json";
    /** @type {(key: string, value: any) => any} */
    const replacer = (key, value) => (key === "double_me" ? value * 2 : value);
    await updateFile(file, newVersion, {
      json: { replacer: replacer },
      quiet: true,
    }).catch((err) => expect(err).toBeFalsy());

    const json = await fs.readJson(file);
    expect(json).toHaveProperty("version", newVersion);
    expect(json).toHaveProperty("title");
    expect(json).toHaveProperty("double_me", 10);
  });

  test("should increment a json file, also using a reviver function", async () => {
    const file = "file.json";
    /** @type {(key: string, value: any) => any} */
    const reviver = (key, value) => (key === "double_me" ? value * 2 : value);
    await updateFile(file, newVersion, {
      json: { reviver: reviver },
      quiet: true,
    }).catch((err) => expect(err).toBeFalsy());
    const json = await fs.readJson(file);
    expect(json).toHaveProperty("version", newVersion);
    expect(json).toHaveProperty("title");
    expect(json).toHaveProperty("double_me", 10);
  });

  test("should increment a json file and set a specific indentation", async () => {
    const file = "file.json";
    const spaces = 4;
    const regex = new RegExp("^ {" + spaces + '}"version":', "m");
    await updateFile(file, newVersion, {
      json: { space: spaces },
      quiet: true,
    }).catch((err) => expect(err).toBeFalsy());

    const data = await fs.readFile(file);
    expect(data.toString()).toMatch(regex);
  });

  test("should parse csscomb file and add version (issue #6)", async () => {
    const file = "csscomb-issue-6.json";
    const result = await updateFile(file, newVersion, { quiet: true });
    const actual = JSON.parse((await fs.readFile(file)).toString());
    expect(result).toHaveProperty("oldVersion", undefined);
    expect(actual).toHaveProperty("version", newVersion);
  });

  test("new json options should be merged over defaults", async () => {
    const file = "package.json";
    const result = await updateFile(file, newVersion, {
      quiet: true,
      json: { thing: 1 },
    });
    expect(result.data).toMatch('{\n  "');
  });

  test("should sort package.json when sort:true in json options ", async () => {
    const file = "unsorted-package.json";
    const result = await updateFile(file, newVersion, {
      quiet: true,
      json: { sort: true },
    });
    expect(result.data).toMatch(/\{\s*"name/);
    expect(Object.keys(JSON.parse(result.data))[0]).toBe("name");
  });
});

/**
 * A prefix that doesn't match anything in the file used to crash the JSON
 * handler instead of falling back to the parsed document.
 * @link https://github.com/joemaller/version-everything/issues/55
 */
describe("JSON with a prefix that doesn't match (#55)", () => {
  test("Updates the version key when the prefix isn't found", async () => {
    const file = "unmatched-prefix.json";
    await fs.writeFile(file, '{"name":"app","version":"1.0.0"}\n');
    const result = await updateFile(file, newVersion, {
      quiet: true,
      prefixes: ["no-such-prefix:"],
    });
    expect(JSON.parse(result.data)).toEqual({
      name: "app",
      version: newVersion,
    });
    expect(result.oldVersion).toBe("1.0.0");
  });

  test("Adds a version key when the file has no version at all", async () => {
    const file = "unmatched-prefix-no-version.json";
    await fs.writeFile(file, '{"name":"app"}\n');
    const result = await updateFile(file, newVersion, {
      quiet: true,
      prefixes: ["no-such-prefix:"],
    });
    expect(JSON.parse(result.data)).toEqual({
      name: "app",
      version: newVersion,
    });
  });
});

/**
 * A JSON root that isn't an object can't hold a version key. Setting one
 * on an array just reformats the file and logs a version that was never
 * written, so these reject with the file's name instead.
 * @link https://github.com/joemaller/version-everything/issues/62
 */
describe("JSON files with a root that isn't an object (#62)", () => {
  test.each([
    ["an array", "[1, 2]\n", "array"],
    ["an empty array", "[]\n", "array"],
    ["an array of objects with versions", '[{"version":"1.0.0"}]\n', "array"],
    ["null", "null\n", "null"],
    ["a string", '"1.0.0"\n', "string"],
    ["a number", "5\n", "number"],
  ])(
    "Rejects, naming the file, when the root is %s",
    async (_name, contents, kind) => {
      const file = "odd-root.json";
      await fs.writeFile(file, contents);
      await expect(
        updateFile(file, newVersion, { quiet: true }),
      ).rejects.toThrow(new RegExp(`odd-root\\.json.*root.*object.*${kind}`));
      expect(await fs.readFile(file, "utf8")).toBe(contents);
    },
  );

  test("Doesn't log an update for an array root", async () => {
    const file = "array-root.json";
    await fs.writeFile(file, "[1, 2]\n");
    let output = "";
    console.log = (str) => (output += str);
    await expect(updateFile(file, newVersion, {})).rejects.toThrow();
    expect(output).not.toMatch(/Updated/);
  });

  test("An array root is still updated when a prefix matches", async () => {
    // The prefix pass edits the text, so no version key has to be added.
    const file = "array-root-prefix.json";
    await fs.writeFile(file, '["app 1.0.0", "other 1.0.0"]\n');
    const result = await updateFile(file, newVersion, {
      quiet: true,
      prefixes: ["app "],
    });
    expect(JSON.parse(result.data)).toEqual([
      `app ${newVersion}`,
      "other 1.0.0",
    ]);
    expect(JSON.parse(await fs.readFile(file, "utf8"))).toEqual([
      `app ${newVersion}`,
      "other 1.0.0",
    ]);
  });
});
