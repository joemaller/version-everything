// @ts-check

import { describe, expect, test } from "vitest";

import combineRegexp from "../app/lib/regexp-escape-combine.js";

describe("Combine Strings", () => {
  test("Escape an array containing one string", () => {
    const input = ["3.1.4"];
    const expected = "(?:3\\.1\\.4)";
    expect(combineRegexp(input)).toBe(expected);
  });

  test("Escape  a bare string", () => {
    const input = "3.1.4";
    const expected = "(?:3\\.1\\.4)";
    expect(combineRegexp(input)).toBe(expected);
  });

  test("Deal with empty strings", () => {
    const input = "";
    const expected = "";
    expect(combineRegexp(input)).toBe(expected);
  });

  test("Deal with empty array", () => {
    /** @type {string[]} */
    const input = [];
    const expected = "";
    expect(combineRegexp(input)).toBe(expected);
  });

  test("Deal with array containing empty strings", () => {
    const input = [""];
    const expected = "";
    expect(combineRegexp(input)).toBe(expected);
  });

  test("Deal with mixed array of strings and empty strings", () => {
    const input = ["and.1", "", "{?."];
    const expected = "(?:and\\.1|\\{\\?\\.)";
    expect(combineRegexp(input)).toBe(expected);
  });

  test("Deal with array containing other stuff", () => {
    const input = [true, false, { a: 12 }, [1, 2, 3], [{ a: "dog" }]];
    expect(() =>
      // Intentionally passes non-strings to verify it throws.
      combineRegexp(/** @type {any} */ (input)),
    ).toThrow();
  });

  test("Escape and combine an array of many strings", () => {
    const input = ["1.2.3", "4.5.6"];
    const expected = "(?:1\\.2\\.3|4\\.5\\.6)";
    expect(combineRegexp(input)).toBe(expected);
  });

  test("Remove duplicate strings before escaping", () => {
    const input = ["1.2.3", "1.2.3", "4.5.6", "1.2.3"];
    const expected = "(?:1\\.2\\.3|4\\.5\\.6)";
    expect(combineRegexp(input)).toBe(expected);
  });

  // @link https://github.com/joemaller/version-everything/issues/54
  describe("Longest strings first", () => {
    test("A longer version is placed before a shorter one", () => {
      const input = ["1.0.1", "1.0.10"];
      const expected = "(?:1\\.0\\.10|1\\.0\\.1)";
      expect(combineRegexp(input)).toBe(expected);
    });

    test("A prerelease is placed before its release", () => {
      const input = ["1.0.0", "1.0.0-rc.1"];
      const expected = "(?:1\\.0\\.0\\x2drc\\.1|1\\.0\\.0)";
      expect(combineRegexp(input)).toBe(expected);
    });

    test("Equal-length strings keep their order", () => {
      const input = ["4.5.6", "1.0.10", "1.2.3", "7.8.9"];
      const expected = "(?:1\\.0\\.10|4\\.5\\.6|1\\.2\\.3|7\\.8\\.9)";
      expect(combineRegexp(input)).toBe(expected);
    });

    test("Duplicates are removed and the result matches the longest", () => {
      const input = ["1.0.1", "1.0.10", "1.0.1", "1.0.10"];
      const combined = combineRegexp(input);
      expect(combined).toBe("(?:1\\.0\\.10|1\\.0\\.1)");
      expect("1.0.10".match(new RegExp(combined))?.[0]).toBe("1.0.10");
    });

    test("Length is measured before escaping", () => {
      // Escaped, "a.b.c" (8 chars) is longer than "abcdefg" (7 chars).
      const input = ["a.b.c", "abcdefg"];
      const expected = "(?:abcdefg|a\\.b\\.c)";
      expect(combineRegexp(input)).toBe(expected);
    });
  });
});
