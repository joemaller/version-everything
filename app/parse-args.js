// @ts-check
import path from "node:path";

const parseArgs = (yargsObject = { _: [] }) => {
  if (yargsObject.v) {
    return false;
  }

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
