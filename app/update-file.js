// @ts-check

import path from "node:path";
import chalk from "chalk";
import fs from "fs-extra";
import isPlainObject from "lodash.isplainobject";
import YAML from "yaml";
import extensions from "./extension-map.js";
import bumpJSON from "./lib/bump-json.js";

import bumpPlainText from "./lib/bump-plain-text.js";
import bumpPlist from "./lib/bump-plist.js";
import bumpXML from "./lib/bump-xml.js";
import bumpYAML from "./lib/bump-yaml.js";
import logInit from "./lib/log-init.js";
import normalizePrefixes from "./lib/normalize-prefixes.js";

/**
 * @typedef {object} Config
 * @property {boolean} quiet
 * @property {boolean} dryRun
 * @property {{ space: number, replacer: any, reviver: any, sort?: boolean }} json
 * @property {{ spaces: number, parser?: any, builder?: any }} xml
 * @property {{ nullStr: string }} yaml
 * @property {(string|RegExp)[]} prefixes
 * @property {string|string[]} [prefix] Legacy alias merged into prefixes
 */

/**
 * @param {any} result
 * @param {string} file
 * @param {string} version
 * @param {Config} config
 */
const writeLogResult = async (result, file, version, config) => {
  if (!result) {
    return;
  }

  const log = logInit(config.quiet);

  let updateMsg =
    `Updated ${chalk.magenta(path.basename(file))} ` +
    `from ${chalk.gray(result.oldVersion)} ` +
    `to ${chalk.cyan(version)}`;

  if (!config.dryRun) {
    await fs.writeFile(file, result.data);
  } else {
    updateMsg = updateMsg.replace(
      /^Updated/g,
      chalk.gray("[dry run]") + " Not updating",
    );
  }

  log(updateMsg);

  return result;
};

/** @type {Config} */
const defaultOptions = {
  quiet: false,
  dryRun: false,
  json: { space: 2, replacer: null, reviver: null },
  xml: { spaces: 2 },
  yaml: { nullStr: "" },
  prefixes: [],
};

/**
 * @param {String} file
 * @param {String} version
 * @param {any} options
 * @returns {Config}
 */
const getConfig = (file, version, options) => {
  if (!file) {
    throw new Error("A file argument is required.");
  }
  if (!version) {
    throw new Error("A version argument (string) is required.");
  }

  if (!isPlainObject(options)) {
    throw new Error("Options should be an object.");
  }

  const config = { ...defaultOptions, ...options };
  config.json = { ...defaultOptions.json, ...options.json };
  config.xml = { ...defaultOptions.xml, ...options.xml };
  config.yaml = { ...defaultOptions.yaml, ...options.yaml };
  config.prefixes = normalizePrefixes(config, logInit(config.quiet));
  delete config.prefix;

  return config;
};

/**
 * Bump YAML only when the document already has a top-level `version` key.
 * YAML is permissive enough that almost any text parses as YAML (#40, #56),
 * so for files with an unrecognized or missing extension it must not be
 * trusted otherwise, and such files must never gain a `version` key this
 * way. Explicit .yml/.yaml files don't use this and keep adding one.
 * @param {string} data
 * @param {string} version
 * @param {Config} config
 * @returns
 */
const bumpYAMLWithExistingVersion = (data, version, config) => {
  const parsed = YAML.parse(data);
  if (!isPlainObject(parsed) || !Object.hasOwn(parsed, "version")) {
    return;
  }
  return bumpYAML(data, version, config);
};

/**
 * Sends files to the correct bumping function, writes the result
 * @param {String} file    [description]
 * @param {String} version [description]
 * @param {Object} options Config options, quiet, json, xml and yaml
 * @return {Promise<any>}
 */
const updateFile = async (file, version, options = {}) => {
  let result;
  const config = getConfig(file, version, options);

  /**
   * Try all files based on file extension
   * Then, for unrecognized or missing extensions, try structured JSON and
   * XML, then plain text, and only then YAML with an existing version key
   */
  // A file that can't be read (missing, no permission, a directory) rejects,
  // just like a file that can't be written. Dry runs too: the file must be
  // read to report what would change.
  // @link https://github.com/joemaller/version-everything/issues/86
  const data = await fs.readFile(file, "utf8");
  const ext = path.extname(file).toLowerCase().slice(1);

  /**
   * A file that can't be parsed or updated rejects with the file's name, so
   * the message makes sense when several files are processed at once.
   * @link https://github.com/joemaller/version-everything/issues/65
   */
  try {
    switch (true) {
      case extensions.json.includes(ext):
        result = bumpJSON(data, version, config);
        break;

      case extensions.xml.includes(ext):
        result = bumpXML(data, version, config);
        break;

      case extensions.plist.includes(ext):
        result = bumpPlist(data, version, config);
        break;

      case extensions.yaml.includes(ext):
        result = bumpYAML(data, version, config);
        break;

      case extensions.text.includes(ext):
        result = bumpPlainText(data, version, config);
        break;

      default:
        // no extension match
        // trying file as unmarked JSON
        try {
          result = bumpJSON(data, version, config);
        } catch (_err) {}
        if (!result) {
          // No result, trying file as XML
          try {
            result = bumpXML(data, version, config);
          } catch (_error) {}
        }
        if (!result) {
          // No result, trying file as plain text (RegExp). This runs before
          // YAML because YAML is very permissive (#40, #56): almost any text
          // parses as YAML, so trying it first could rewrite or collapse
          // files that are really plain text, such as Dockerfiles.
          result = bumpPlainText(data, version, config);
        }
        if (!result) {
          // No result, trying file as YAML, but only if it already parses as
          // a mapping with a top-level `version` key. Files with an
          // unrecognized or missing extension never gain a `version` key.
          // @link https://github.com/joemaller/version-everything/issues/56
          try {
            result = bumpYAMLWithExistingVersion(data, version, config);
          } catch (_error) {}
        }
    }
  } catch (err) {
    throw new Error(
      `Unable to update ${file}: ${/** @type {Error} */ (err).message}`,
      {
        cause: err,
      },
    );
  }

  return writeLogResult(result, file, version, config);
};

export default updateFile;
