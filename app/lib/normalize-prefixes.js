// @ts-check

/** Shown when an empty prefix is dropped. An empty pattern matches every semver. */
export const EMPTY_PREFIX_WARNING =
  "⚠️ Ignoring empty prefix; an empty string matches every version.";

/**
 * An empty string compiles to `(?:)` and matches every semver.
 * @param {unknown} prefix
 * @returns {boolean}
 */
export function isEmptyPrefix(prefix) {
  if (typeof prefix === "string") {
    return prefix.length === 0;
  }
  if (prefix instanceof RegExp) {
    // new RegExp("") compiles to /(?:)/, which matches every semver.
    return prefix.source === "(?:)";
  }
  return false;
}

/**
 * Flatten one prefix value into usable patterns.
 * Empty strings and empty regexes are removed. Other values are dropped.
 * @param {unknown} value
 * @returns {{ prefixes: (string | RegExp)[], droppedEmpty: boolean }}
 */
export function collectPrefixes(value) {
  if (value == null) {
    return { prefixes: [], droppedEmpty: false };
  }

  /** @type {(string | RegExp)[]} */
  const prefixes = [];
  let droppedEmpty = false;

  for (const prefix of [value].flat()) {
    if (isEmptyPrefix(prefix)) {
      droppedEmpty = true;
      continue;
    }
    if (typeof prefix === "string" || prefix instanceof RegExp) {
      prefixes.push(prefix);
    }
  }

  return { prefixes, droppedEmpty };
}

/**
 * Merge `prefix` and `prefixes`, dropping empty entries.
 * Logs once when any empty entry was removed.
 * @param {{ prefix?: unknown, prefixes?: unknown }} options
 * @param {(message?: any, ...args: any[]) => void} [log]
 * @returns {(string | RegExp)[]}
 */
export default function normalizePrefixes(options, log) {
  const fromPrefix = collectPrefixes(options.prefix);
  const fromPrefixes = collectPrefixes(options.prefixes);
  if ((fromPrefix.droppedEmpty || fromPrefixes.droppedEmpty) && log) {
    log(EMPTY_PREFIX_WARNING);
  }
  return [...fromPrefix.prefixes, ...fromPrefixes.prefixes];
}
