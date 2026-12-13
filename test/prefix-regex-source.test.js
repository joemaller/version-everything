// @ts-check

import { describe, expect, test } from "vitest";
import bumpPlainText from "../app/lib/bump-plain-text.js";

const newVersion = "9.8.7";

/**
 * @param {string} data
 * @param {string | RegExp} prefix
 * @returns {string | undefined}
 */
const bump = (data, prefix) =>
  bumpPlainText(data, newVersion, { prefixes: [prefix] })?.data;

describe("String prefixes are regex source", () => {
  test("an unescaped dot matches any character", () => {
    expect(bump("tag v1x0 1.2.3\n", "v1.0 ")).toBe(`tag v1x0 ${newVersion}\n`);
    expect(bump("tag v1.0 1.2.3\n", "v1.0 ")).toBe(`tag v1.0 ${newVersion}\n`);
  });

  test("an escaped dot only matches a literal dot", () => {
    expect(bump("tag v1x0 1.2.3\n", "v1\\.0 ")).toBeUndefined();
    expect(bump("tag v1.0 1.2.3\n", "v1\\.0 ")).toBe(
      `tag v1.0 ${newVersion}\n`,
    );
  });
});

describe("RegExp prefixes use their source", () => {
  test("a RegExp prefix behaves like its source string", () => {
    const data = "tag v1x0 1.2.3\ntag v1.0 4.5.6\n";
    expect(bump(data, /v1\.0 /)).toBe(bump(data, "v1\\.0 "));
    expect(bump(data, /v1.0 /)).toBe(bump(data, "v1.0 "));
  });

  test("case-sensitive RegExp still matches case-insensitively", () => {
    expect(bump("img:1.2.3\n", /IMG:/)).toBe(`img:${newVersion}\n`);
    expect(bump("img:1.2.3\n", "IMG:")).toBe(`img:${newVersion}\n`);
  });

  test("^ matches at line starts without the m flag", () => {
    expect(bump("first\nimg:1.2.3\n", /^img:/)).toBe(
      `first\nimg:${newVersion}\n`,
    );
  });

  test("every occurrence is replaced without the g flag", () => {
    expect(bump("img:1.2.3 img:1.2.3\n", /img:/)).toBe(
      `img:${newVersion} img:${newVersion}\n`,
    );
  });

  test("the sticky flag is ignored", () => {
    expect(bump("xx img:1.2.3\n", /img:/y)).toBe(`xx img:${newVersion}\n`);
  });

  test("the dotAll flag is ignored", () => {
    expect(bump("a\nb:1.2.3\n", /a.b:/s)).toBeUndefined();
  });
});
