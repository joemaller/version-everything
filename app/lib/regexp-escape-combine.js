import escapeStringRegexp from "escape-string-regexp";

/**
 * Regexp-escapes strings then combines them into a single pattern
 * This project uses it exclusively for semver strings, but ti will handle
 * any string value.
 * @param {String|String[]} input A string or array of strings
 */
export default (input) => {
  const patterns = typeof input === "string" ? [input] : input;
  const combined = [...new Set(patterns)]
    .filter(Boolean)
    .map((i) => {
      if (typeof i !== "string") {
        throw new Error("patterns must be strings");
      }
      return i;
    })
    /**
     * Longest first (stable, so equal lengths keep their order). Alternation
     * takes the first option that matches, so "1.0.1" listed before "1.0.10"
     * would match the start of "1.0.10" in patterns with nothing required
     * after the version.
     * @link https://github.com/joemaller/version-everything/issues/54
     */
    .sort((a, b) => b.length - a.length)
    .map((pat) => {
      return escapeStringRegexp(pat);
    })
    .join("|");
  return combined.length ? `(?:${combined})` : combined;
};
