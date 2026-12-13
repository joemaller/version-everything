// @ts-check
import sortPackageJson from "sort-package-json";
import bumpPlainText from "./bump-plain-text.js";

/**
 * @param {string} data
 * @param {string} version
 * @param {{ prefixes: (string|RegExp)[], json: { reviver?: any, replacer?: any, space?: any, sort?: boolean } }} config
 */
export default function (data, version, config) {
  /** @type {{ data?: string, oldVersion?: string } | undefined} */
  let prefixData = {};
  let hasVersion = false;

  if (config.prefixes.length > 0) {
    prefixData = bumpPlainText(data, version, config);
    hasVersion = !!prefixData?.data;
  }

  let json = JSON.parse(prefixData?.data || data, config.json.reviver);
  const oldVersion = json.version;

  if (!hasVersion) {
    json.version = version;
  }

  if (config.json.sort) {
    json = sortPackageJson(json);
  }

  return {
    oldVersion: oldVersion,
    data: JSON.stringify(json, config.json.replacer, config.json.space),
  };
}
