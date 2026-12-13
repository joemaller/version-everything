// @ts-check
// const YAML = require("yaml");
import YAML from "yaml";

// const bumpPlainText = require("./bump-plain-text");
import bumpPlainText from "./bump-plain-text.js";

/**
 *
 * @param {string} data
 * @param {string} version
 * @param {{yaml: object, prefixes: (string|RegExp)[] }} config
 * @returns
 */
export default function (data, version, config) {
  /** @type {{ data?: string, oldVersion?: string } | undefined} */
  let prefixData = {};
  let hasVersion = false;

  if (config.prefixes.length > 0) {
    prefixData = bumpPlainText(data, version, config);
    hasVersion = !!prefixData?.data;
  }

  /** @type {object} */
  const yamlObj = YAML.parse(prefixData?.data || data);

  // TODO: Does this also need to check for Arrays and Strings?
  if (yamlObj === null) {
    throw new Error("YAML.parse() returned null");
  }

  const yamlData = YAML.parseDocument(prefixData?.data || data, config.yaml);
  const oldVersion = yamlData.get("version") || prefixData?.oldVersion;

  if (!hasVersion) {
    yamlData.set("version", version);
  }

  return {
    oldVersion: oldVersion,
    data: yamlData.toString(config.yaml),
  };
}
