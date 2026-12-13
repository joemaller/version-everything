// @ts-check

import { describe, expect, test } from "vitest";
import bumpPlainText from "../app/lib/bump-plain-text.js";
import normalizePrefixes from "../app/lib/normalize-prefixes.js";

describe("normalizePrefixes", () => {
  test("drops empty prefixes when no logger is passed", () => {
    expect(normalizePrefixes({ prefix: "", prefixes: [""] })).toEqual([]);
  });

  test("drops values that are not strings or regexps", () => {
    expect(
      normalizePrefixes({ prefix: [null, 1, "prefix1:"], prefixes: undefined }),
    ).toEqual(["prefix1:"]);
  });
});

describe("bumpPlainText empty prefix", () => {
  test("skips an empty prefix instead of matching every semver", () => {
    const data = "image: namespace/img:1.2.3 extra\n";
    expect(bumpPlainText(data, "9.9.9", { prefixes: [""] })).toBeUndefined();
  });

  test("updates default patterns when prefixes is missing", () => {
    const result = bumpPlainText("Version: 1.2.3\n", "9.9.9", {});
    expect(result?.data).toMatch("Version: 9.9.9");
  });
});
