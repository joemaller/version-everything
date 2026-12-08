import { expect, test } from "vitest";
import versionEverything from "../index.js";
import bumpYaml from "../app/lib/bump-yaml.js";

test("invalid SemVer is reported as an Error", () => {
  const update = () =>
    versionEverything({ version: "invalid", quiet: true });
  expect(update).toThrow(Error);
  expect(update).toThrow("No valid SemVer version string found.");
});

test("empty YAML is reported as an Error", () => {
  const update = () => bumpYaml("", "1.2.3", { prefixes: [] });
  expect(update).toThrow(Error);
  expect(update).toThrow("YAML.parse() returned null");
});
