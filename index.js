// @ts-check

import { resolve } from "node:path";
import { cosmiconfig } from "cosmiconfig";
import { glob, hasMagic } from "glob";
import { readPackageUpSync } from "read-package-up";
import semver from "semver";
import getPackageJson from "./app/get-package-json.js";
import logInit from "./app/lib/log-init.js";
import normalizePrefixes from "./app/lib/normalize-prefixes.js";
import updateFile from "./app/update-file.js";

/**
 * The args object should contain a files array any other documented options
 *
 * "{
 *   files: ["file1.js", "file2.json"],
 *   prefix: ['namespace/img:'],
 *   quiet: false,
 *   json: {space: 4}
 * }
 */

/**
 * @typedef {object} VersionEverythingArgs
 * @property {string} [packageJson] Path to a package.json file
 * @property {string} [version] Explicit version string
 * @property {string | string[]} [files] Files or globs to update
 * @property {string | RegExp | (string | RegExp)[]} [prefix] Version prefix or prefixes
 * @property {string | RegExp | (string | RegExp)[]} [prefixes] Version prefix or prefixes
 * @property {boolean} [quiet] Suppress logging
 * @property {boolean} [dryRun] Report changes without writing files
 * @property {object} [json] JSON formatting options
 * @property {object} [xml] XML formatting options
 * @property {object} [yaml] YAML formatting options
 * @property {object} [config] Additional configuration
 */

/**
 * Updates the version number in specified files
 * @param  {VersionEverythingArgs} args An array of files, a single filename or an
 * object representation of a package.json file.
 * @returns {Promise<unknown[]>} Resolves with the per-file update
 * results; errors (invalid version, unreadable package.json, config load or
 * parse failures) reject the returned promise rather than throwing
 * synchronously.
 * @throws {Error} (as a rejection) when a listed file can't be read, parsed
 * or written. Every file is attempted, and all have finished, before the
 * Promise rejects.
 * @throws {AggregateError} (as a rejection) when more than one file fails.
 * Its message lists each failure on its own line; `errors` holds the
 * original errors.
 */
export default async function (args = {}) {
  /**
   * If packageJson is specified in args, use that or fail if it can't be loaded
   * Otherwise find the closest package.json file as always
   */
  /** @type {any} */
  let data;
  if (args.packageJson) {
    data = getPackageJson(args);
  } else {
    data = readPackageUpSync({ normalize: false });
  }

  /**
   * No package.json up-tree: usable only with an explicit version (API
   * argument, or a config file version used only in this case). Fall back
   * to the cwd for the config search and fail with a clear error below
   * if no version is available.
   * @link https://github.com/joemaller/version-everything/issues/60
   */
  /** @type  string */
  const path = data?.path ?? process.cwd();
  /** @type  any */
  const packageJson = data?.packageJson ?? {};

  const explorer = cosmiconfig("version-everything", {
    searchStrategy: "project",
  });
  /** @type {{ config: any, filepath?: string }} */
  const configFile = (await explorer.search(path)) || { config: {} };

  /**
   * A config file which exports a bare array is treated as a list of files.
   * @link https://github.com/joemaller/version-everything/issues/3
   */
  if (Array.isArray(configFile.config)) {
    configFile.config = { files: configFile.config };
  }

  const options = { ...configFile.config, ...args };
  const log = logInit(options.quiet);

  const version = semver.clean(
    args.version || (data ? packageJson.version : options.version) || "",
  );
  if (!version) {
    throw new Error(
      data
        ? "No valid SemVer version string found."
        : "No package.json found and no explicit version was provided. " +
            'Pass a valid SemVer version (the API "version" option or a ' +
            'config file "version"), or use --package-json/-p to point at ' +
            "a package.json file.",
    );
  }
  log(`Current version is "${version}"`);

  /**
   * Prefixes passed as arguments (CLI or API) replace any `prefix` or
   * `prefixes` from the config file. Arguments holding only empty prefixes
   * don't count, so the config's prefixes are kept.
   * @link https://github.com/joemaller/version-everything/issues/64
   */
  const argPrefixes = normalizePrefixes(args, log);
  options.prefixes = argPrefixes.length
    ? argPrefixes
    : normalizePrefixes(configFile.config, log);
  delete options.prefix;

  /**
   * Expand any glob patterns in the files list. Plain filenames pass through
   * unchanged so missing files still report an error from updateFile.
   * @link https://github.com/joemaller/version-everything/issues/34
   * @type {string[]}
   */
  const fileList = [options?.files || []].flat();
  const expandedFiles = fileList.flatMap((f) => {
    if (typeof f !== "string" || !hasMagic(f)) {
      return f;
    }
    const matches = glob.sync(f, { nodir: true }).sort();
    if (!matches.length) {
      log(`⚠️ No files matched "${f}"`);
    }
    return matches;
  });

  /**
   * Deduplicate expanded paths by their resolved path so a file listed twice
   * or reached via different spellings or overlapping globs is only updated
   * once, avoiding concurrent writes to the same file. Keep the first
   * original spelling for logging and error messages.
   * @link https://github.com/joemaller/version-everything/issues/66
   */
  const seen = new Set();
  const versionFiles = expandedFiles.filter((f) => {
    const resolved = resolve(f);
    if (seen.has(resolved)) {
      return false;
    }
    seen.add(resolved);
    return true;
  });
  delete options.files;

  if (!versionFiles.length) {
    const source = configFile.filepath ? ` in ${configFile.filepath}` : "";
    log(
      `⚠️ No files to version. Expected a "files" array${source}, or files passed as arguments.`,
    );
  }

  // Remove unneeded properties
  delete options.version;
  delete options.config;

  /**
   * Let every file finish before rejecting, so a failure can't leave other
   * files still being written after the returned Promise settles.
   * @link https://github.com/joemaller/version-everything/issues/86
   */
  const settled = await Promise.allSettled(
    versionFiles.map((f) => updateFile(f, version, options)),
  );
  /** @type {any[]} */
  const errors = [];
  /** @type {unknown[]} */
  const results = [];
  for (const s of settled) {
    if (s.status === "rejected") {
      errors.push(s.reason);
    } else {
      results.push(s.value);
    }
  }
  if (errors.length === 1) {
    throw errors[0];
  }
  if (errors.length > 1) {
    throw new AggregateError(
      errors,
      errors.map((/** @type {Error} */ err) => err.message).join("\n"),
    );
  }
  return results;
}
