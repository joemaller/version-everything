// https://semver.org/#is-there-a-suggested-regular-expression-regex-to-check-a-semver-string
// Global flag: use with String.match/replace, not RegExp.test/exec (lastIndex state)
export const semverRegex =
  /(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?/gi;

import { isEmptyPrefix } from "./normalize-prefixes.js";
import combineRegexp from "./regexp-escape-combine.js";
/**
 * The set of semver-containing patterns which will be updated to the new version
 * the `<SEMVER>` token will be replaced with the current version string
 */
export default function (data, version, config) {
  const oldVersions = data.match(semverRegex);
  if (!oldVersions) {
    return;
  }

  /**
   * Each pattern names its parts: `vePre` (text before the version), `veVer`
   * (the version) and optionally `vePost` (text after it). Named groups keep
   * the parts findable when a prefix brings its own capture groups.
   * @link https://github.com/joemaller/version-everything/issues/53
   */
  const patterns = [
    /^(?<vePre>\s*(?:\/\/|#|\*|\/\*{1,2})*\s*Version:?\s*)(?<veVer><SEMVER>)(?<vePost>\s*(?:\*\/\s*)?)$/gim,
    /(?<vePre>v)(?<veVer><SEMVER>)(?<vePost>\s*)$/gim, // simple "v1.2.34" string at the end of a line
    /^(?<vePre>\s*(?:\*|\/\*{1,2})\s+@version\s*(?:[^:]*:)?\s*)(?<veVer><SEMVER>)/gim, // phpdoc @version tag
    /^(?<vePre>\s*LABEL\s+(?:version|"version")=")(?<veVer><SEMVER>)(?<vePost>")/gim,
    /^(?<vePre>\s*"Project-Id-Version:[^"\n]*?\s)(?<veVer><SEMVER>)/gim, // gettext PO/POT header
  ];

  for (const prefix of config.prefixes || []) {
    if (isEmptyPrefix(prefix)) {
      continue;
    }
    // Prefixes can be RegExps or Strings, so roundtrip it to a RegExp again, then concat the source
    const prefixRegex = new RegExp(prefix);
    patterns.push(
      new RegExp(`(?<vePre>${prefixRegex.source})(?<veVer><SEMVER>)`, "gim"),
    );
  }

  const oldVersionsRegex = combineRegexp(oldVersions);

  const matches = patterns
    .map((pat) => {
      const regex = new RegExp(
        pat.source.replace(/<SEMVER>/g, oldVersionsRegex),
        pat.flags,
      );
      return { pattern: regex, match: regex.exec(data) };
    })
    .filter((pat) => pat.match);

  if (matches.length) {
    let newData = data;

    matches.forEach((regex) => {
      // A replacer function, not a replacement string, so nothing in the
      // matched text is read as `$1`-style replacement syntax.
      newData = newData.replace(regex.pattern, (...args) => {
        // With named groups, String.replace passes the groups object as the
        // replacer's last argument, after the offset and the whole string.
        const { vePre, vePost = "" } = args.at(-1);
        return `${vePre}${version}${vePost}`;
      });
    });

    return { data: newData, oldVersion: matches[0].match.groups?.veVer };
  }
}
