// @ts-check
import path from "node:path";

/**
 * The subset of yargs' parsed output this project reads.
 * @typedef {object} ParsedArgs
 * @property {(string|number)[]} _ Positional file arguments
 * @property {boolean} [v] Version flag
 * @property {string} [packageJson] Path to a package.json file
 * @property {boolean} [quiet] Suppress logging
 * @property {boolean} [dry-run] Report changes without writing files
 * @property {string|string[]} [prefix] Version prefix or prefixes
 */

/**
 * @param {ParsedArgs} yargsObject
 */
const parseArgs = (yargsObject = { _: [] }) => {
  if (yargsObject.v) {
    return false;
  }

  /** @type {Record<string, any>} */
  const config = {};

  if (yargsObject.packageJson) {
    config.packageJson = path.resolve(yargsObject.packageJson);
  }
  if (yargsObject._.length) {
    config.files = yargsObject._;
  }
  if (yargsObject.quiet) {
    config.quiet = yargsObject.quiet;
  }
  if (yargsObject["dry-run"]) {
    config.dryRun = yargsObject["dry-run"];
  }
  if (yargsObject.prefix) {
    config.prefixes = yargsObject.prefix;
  }

  return config;
};
export default parseArgs;
