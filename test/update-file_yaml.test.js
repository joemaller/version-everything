// @ts-check

import fs from "fs-extra";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import YAML from "yaml";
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

describe("YAML files", () => {
  test("should report the previous version (yaml file)", async () => {
    const file = "file.yml";
    const result = await updateFile(file, newVersion, { quiet: true }).catch(
      (err) => expect(err).toBeFalsy(),
    );
    expect(result).toHaveProperty("oldVersion");
  });

  test("should report missing previous versions as undefined (yaml file)", async () => {
    const file = "no-version.yml";
    const result = await updateFile(file, newVersion, { quiet: true });
    expect(result).toHaveProperty("oldVersion", undefined);
  });

  test("should increment a top-level attribute in a yaml file", async () => {
    const file = "file.yml";
    await updateFile(file, newVersion, { quiet: true }).catch((err) =>
      expect(err).toBeFalsy(),
    );
    const data = await fs.readFile(file, "utf8");
    const yamlData = YAML.parse(data);
    expect(yamlData).toHaveProperty("version", newVersion);
  });

  test("should preserve comments in YAML files", async () => {
    const file = "prefix-no-version-docker-compose.yml";
    const result = await updateFile(file, newVersion, { quiet: true });
    expect(result.data).toMatch(/\s*# image:/gim);
    expect(result.data).toMatch(/\n\n/gim);
  });

  // TODO: specify something like {key: '_playbook_version'} to update that key with the version
  test.skip("should increment a top-level custom attribute in a yaml file", () => {});

  // TODO: specify something like {key: 'config.version'} to update that nested key with the version
  test.skip("should increment a nested custom attribute in a yaml file", () => {});
  test.skip("should increment a plain-text comment in a yaml file", () => {});
  test.skip("should increment yaml frontmatter in a markdown file", () => {});

  test("empty yaml file show throw", async () => {
    const file = "empty.yml";
    await expect(updateFile(file, newVersion, { quiet: true })).rejects.toThrow(
      new Error("YAML.parse() returned null"),
    );
  });

  test("invalid yaml should throw", async () => {
    const file = "invalid.yml";
    await expect(updateFile(file, newVersion, { quiet: true })).rejects.toThrow(
      'Missing closing "quote',
    );
  });

  test("don't update version comment in yaml without prefix", async () => {
    const file = "comment-and-attribute.yml";
    await updateFile(file, newVersion, { quiet: true });
    const data = await fs.readFile(file, "utf8");
    const yamlData = YAML.parse(data);
    expect(yamlData).toHaveProperty("version", newVersion);
  });

  /**
   * ANY prefix will cause the file to be pre-parsed as plaintext, so the comment
   * will be updated prior to the data attribute.
   * Not loving this, it seems like a filthy hack.
   */
  test("update attribute and version comment in yaml with prefix", async () => {
    const file = "comment-and-attribute.yml";
    await updateFile(file, newVersion, { quiet: true, prefixes: ["anything"] });
    const data = await fs.readFile(file, "utf8");
    const yamlData = YAML.parse(data);
    expect(yamlData).toHaveProperty("version", newVersion);
    expect(data).toMatch(`Version: ${newVersion}`);
  });

  test("empty prefix updates the version field and leaves the comment", async () => {
    const file = "comment-and-attribute.yml";
    await updateFile(file, newVersion, { quiet: true, prefixes: [""] });
    const data = await fs.readFile(file, "utf8");
    const yamlData = YAML.parse(data);
    expect(yamlData).toHaveProperty("version", newVersion);
    expect(data).toMatch("Version: 1.2.3");
    expect(data).not.toMatch(`Version: ${newVersion}`);
  });
});

/**
 * A prefix that doesn't match anything in the file used to crash the YAML
 * handler instead of falling back to the parsed document.
 * @link https://github.com/joemaller/version-everything/issues/55
 */
describe("YAML with a prefix that doesn't match (#55)", () => {
  test("Adds a version key and leaves other versions alone", async () => {
    const file = "unmatched-prefix.yml";
    await fs.writeFile(file, "image: app:1.0.0\n");
    const result = await updateFile(file, newVersion, {
      quiet: true,
      prefixes: ["no-such-prefix:"],
    });
    expect(YAML.parse(result.data)).toEqual({
      image: "app:1.0.0",
      version: newVersion,
    });
  });

  test("Adds a version key when the file has no version at all", async () => {
    const file = "unmatched-prefix-no-version.yml";
    await fs.writeFile(file, "name: app\n");
    const result = await updateFile(file, newVersion, {
      quiet: true,
      prefixes: ["no-such-prefix:"],
    });
    expect(YAML.parse(result.data)).toEqual({
      name: "app",
      version: newVersion,
    });
  });
});
