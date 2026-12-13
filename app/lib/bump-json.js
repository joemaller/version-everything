// @ts-check
import isPlainObject from "lodash.isplainobject";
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

  /**
   * A version key can only be added to an object. For any other root (an
   * array, null, a string...) the update would be reported but never written.
   * A prefix match edits the text directly, so it doesn't need a key.
   * @link https://github.com/joemaller/version-everything/issues/62
   */
  if (!hasVersion && !isPlainObject(json)) {
    const kind = Array.isArray(json)
      ? "array"
      : json === null
        ? "null"
        : typeof json;
    throw new Error(
      `The root of a JSON file must be an object to hold a version, found ${kind}.`,
    );
  }

  const oldVersion = isPlainObject(json) ? json.version : undefined;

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
