// @ts-check

import fs from "fs-extra";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import bumpPlainText from "../app/lib/bump-plain-text.js";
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

describe("Update prefixed versions", () => {
  test("should update prefixed versions (in a markdown Readme file)", async () => {
    const file = "readme-with-docker-image-tag.md";
    const result = await updateFile(file, newVersion, {
      quiet: true,
      prefixes: ["namespace/image-name:"],
    });
    const actual = (await fs.readFile(file)).toString();
    expect(result.data).not.toMatch(result.oldVersion);
    expect(actual).toMatch(newVersion);
  });

  test("should use a string prefix)", async () => {
    const file = "prefix-patterns.md";
    const result = await updateFile(file, newVersion, {
      quiet: true,
      prefixes: ["namespace-\\d+/img:"],
    });
    expect(result.data).not.toMatch("namespace-11/img:1.2.3");
    expect(result.data).toMatch("namespace/img:0.0.1");
  });

  test("should use a RegExp String prefix)", async () => {
    const file = "prefix-patterns.md";
    const result = await updateFile(file, newVersion, {
      quiet: true,
      prefixes: ["namespace-\\d+/img:"],
    });
    expect(result.data).not.toMatch("namespace-11/img:1.2.3");
    expect(result.data).toMatch("namespace/img:0.0.1");
  });

  test("should use a RegExp Literal prefix)", async () => {
    const file = "prefix-patterns.md";
    const result = await updateFile(file, newVersion, {
      quiet: true,
      prefixes: [/namespace-\d+\/img:/],
    });
    expect(result.data).not.toMatch("namespace-11/img:1.2.3");
    expect(result.data).toMatch("namespace/img:0.0.1");
  });

  test("should use a mixed array of string and RegExp prefixes)", async () => {
    const file = "prefix-patterns.md";
    const result = await updateFile(file, newVersion, {
      quiet: true,
      prefixes: [
        "namespace-11/img:",
        /namespace-2+\/img:/,
        "namespace-3+/img:",
      ],
    });
    expect(result.data).not.toMatch("namespace-11/img:1.2.3");
    expect(result.data).not.toMatch("namespace-22/img:2.3.4");
    expect(result.data).not.toMatch("namespace-33/img:5.6.7");
    expect(result.data).toMatch("namespace-4567/img:11.222.333");
    expect(result.data).toMatch("namespace/img:0.0.1");
  });

  test("should update multiple prefixes (in a markdown file)", async () => {
    const file = "multiple-prefixes.md";
    const prefixes = ["namespace-1/img:", "namespace-2/img:"];

    const result = await updateFile(file, newVersion, {
      quiet: true,
      prefixes,
    });
    expect(result.data).not.toMatch(result.oldVersion);
    expect(result.data).toMatch(prefixes[0] + newVersion);
    expect(result.data).toMatch(prefixes[1] + newVersion);
    expect(result.data).not.toMatch("namespace-1/img:1.2.3");
  });

  // TODO: Add a fake docker image:tag to XML CData
  test("should apply prefix matching to CData xml files", async () => {
    const file = "cdata-with-prefix.xml";
    const prefix = "namespace/img:";
    const result = await updateFile(file, newVersion, {
      quiet: true,
      prefixes: [prefix],
    });
    expect(result.data).not.toMatch(result.oldVersion);
    expect(result.data).not.toMatch("1.2.3");
    expect(result.data).toMatch(`${prefix}${newVersion}`);
  });

  test("should replace prefixed value in xml as plain text", async () => {
    const file = "prefix-no-version.xml";
    const result = await updateFile(file, newVersion, {
      quiet: true,
      prefixes: ["constellation/list:"],
    });
    expect(result.data).not.toMatch("constellation/list:299.792.458");
    expect(result.data).toMatch("constellation/list:" + newVersion);
    expect(result.data).not.toMatch("<version>");
  });

  test("should update normal XML versions when prefix doesn't find a match", async () => {
    const file = "file.xml";
    const result = await updateFile(file, newVersion, {
      quiet: true,
      prefixes: ["constellation/list:"],
    });
    expect(result).toHaveProperty("oldVersion");
    expect(result.data).not.toMatch(result.oldVersion);
  });

  test("should add missing versions to XML when prefix doesn't find a match", async () => {
    const file = "no-version.xml";
    const result = await updateFile(file, newVersion, {
      quiet: true,
      prefixes: ["constellation/list:"],
    });
    expect(result).toHaveProperty("oldVersion");
    expect(result.data).toMatch("<version>");
  });

  test("should replace prefixed value in JSON as plain text", async () => {
    const file = "prefix-no-version.json";
    const result = await updateFile(file, newVersion, {
      quiet: true,
      prefixes: ["constellation/list:"],
    });
    const actual = JSON.parse(result.data);
    expect(result.data).not.toMatch("constellation/list:299.792.458");
    expect(result.data).toMatch("constellation/list:" + newVersion);
    expect(actual).not.toHaveProperty("version");
  });

  test("should replace prefixed versions in Yaml as plain text (docker-compose files)", async () => {
    const file = "prefix-no-version-docker-compose.yml";
    const result = await updateFile(file, newVersion, {
      quiet: true,
      prefixes: ["namespace/img:"],
    });
    expect(result.data).not.toMatch("namespace/img:4.3.2");
    expect(result.data).toMatch("namespace/img:dev");
    expect(result.data).toMatch("namespace/img:" + newVersion);
    expect(result.data).not.toMatch(
      new RegExp(`\\s*version:\\s+${newVersion}`),
    );
  });

  test("empty prefix leaves unrelated versions in place", async () => {
    const file = "readme-with-docker-image-tag.md";
    /** @type {string[]} */
    const messages = [];
    console.log = (...args) => messages.push(args.map(String).join(" "));
    const result = await updateFile(file, newVersion, {
      prefixes: [""],
    });
    expect(messages.join("\n")).toMatch("Ignoring empty prefix");
    expect(result.data).toMatch("namespace/image-name:4.2.1");
    expect(result.data).toMatch("namespace/image-name:33.44.55");
    expect(result.data).toMatch("namespace/image-name:8.7.6");
  });

  test("quiet suppresses the empty prefix warning", async () => {
    const file = "readme-with-docker-image-tag.md";
    /** @type {string[]} */
    const messages = [];
    console.log = (...args) => messages.push(args.map(String).join(" "));
    await updateFile(file, newVersion, {
      quiet: true,
      prefix: [""],
    });
    expect(messages).toEqual([]);
  });

  test("drops empty entries and still applies real prefixes", async () => {
    const file = "prefix-patterns.md";
    const result = await updateFile(file, newVersion, {
      quiet: true,
      prefixes: ["", "namespace-\\d+/img:"],
    });
    expect(result.data).toMatch(`namespace-11/img:${newVersion}`);
    expect(result.data).toMatch("namespace/img:0.0.1");
  });

  test("Update prefixed version in plist files as plain text", async () => {
    const file = "prefix.plist";
    const { data, oldVersion } = await updateFile(file, newVersion, {
      quiet: true,
      prefixes: ["namespace/img:"],
    });

    expect(data).not.toMatch(`namespace/img:${oldVersion}`);
    expect(data).toMatch(`namespace/img:${newVersion}`);
  });
});

/**
 * Prefixes with capturing groups shifted the group numbers used by the
 * replacement string, so the wrong text was written back.
 * @link https://github.com/joemaller/version-everything/issues/53
 */
describe("Prefixes with capture groups (#53)", () => {
  /**
   * @param {string} data
   * @param {(string|RegExp)[]} prefixes
   */
  const bump = (data, prefixes) =>
    bumpPlainText(data, newVersion, { prefixes });

  test("RegExp prefix with capture groups", () => {
    const result = bump("abc 1.0.0\n", [/(a)(b)c /]);
    expect(result?.data).toBe(`abc ${newVersion}\n`);
    expect(result?.oldVersion).toBe("1.0.0");
  });

  test("RegExp prefix with a capture group, next to a built-in pattern", () => {
    const data = "Version: 1.0.0\nimage/(app):1.0.0\n";
    const result = bump(data, [/image\/\((app)\):/]);
    expect(result?.data).toBe(
      `Version: ${newVersion}\nimage/(app):${newVersion}\n`,
    );
  });

  test("RegExp prefix with a named capture group", () => {
    const result = bump("tag-(beta) 1.0.0\n", [/tag-\((?<channel>\w+)\) /]);
    expect(result?.data).toBe(`tag-(beta) ${newVersion}\n`);
  });

  test("String prefix with a capture group (regex source)", () => {
    const result = bump("img(prod):1.0.0\n", ["img\\((prod)\\):"]);
    expect(result?.data).toBe(`img(prod):${newVersion}\n`);
    expect(result?.oldVersion).toBe("1.0.0");
  });

  test("Surrounding text with replacement specials is left alone", () => {
    const data = "cost $1 $& $` image:1.0.0 $'\n";
    const result = bump(data, ["image:"]);
    expect(result?.data).toBe(`cost $1 $& $\` image:${newVersion} $'\n`);
  });

  test("RegExp prefix with a backreference", () => {
    const result = bump("abcabc 1.0.0\n", [/(abc)\1 /]);
    expect(result?.data).toBe(`abcabc ${newVersion}\n`);
    expect(result?.oldVersion).toBe("1.0.0");
  });

  test("RegExp prefix with alternation groups", () => {
    const data = "image:1.0.0\nimg-1.0.0\n";
    const result = bump(data, [/(image|img)(:|-)/]);
    expect(result?.data).toBe(`image:${newVersion}\nimg-${newVersion}\n`);
    expect(result?.oldVersion).toBe("1.0.0");
  });
});

/**
 * A shorter version must not match as the start of a longer one.
 * @link https://github.com/joemaller/version-everything/issues/54
 */
describe("Prefixed versions where one version starts another", () => {
  test.each([
    ["shorter version first", "ver=1.0.1\nver=1.0.10\n", "1.0.1"],
    ["longer version first", "ver=1.0.10\nver=1.0.1\n", "1.0.10"],
  ])("should replace whole versions, %s", async (_label, input, oldVersion) => {
    const file = "case.txt";
    await fs.writeFile(file, input, "utf8");
    const result = await updateFile(file, newVersion, {
      quiet: true,
      prefixes: ["ver="],
    });
    expect(result.oldVersion).toBe(oldVersion);
    expect(await fs.readFile(file, "utf8")).toBe(
      `ver=${newVersion}\nver=${newVersion}\n`,
    );
  });

  test("should replace whole versions on one line", async () => {
    const file = "case.txt";
    await fs.writeFile(file, "a=1.0.1 b=1.0.10\n", "utf8");
    const result = await updateFile(file, newVersion, {
      quiet: true,
      prefixes: ["[ab]="],
    });
    expect(result.oldVersion).toBe("1.0.1");
    expect(await fs.readFile(file, "utf8")).toBe(
      `a=${newVersion} b=${newVersion}\n`,
    );
  });
});
