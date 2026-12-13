/* eslint no-console: false */

/**
 * Simple conditional wrapper for console.log
 * Honest question. Did I just curry console.log?
 * @param  {boolean} [quiet]  switch to enable logging
 * @return {(message?: any, ...args: any[]) => void} console.log or a noop
 */
export default function (quiet) {
  return quiet ? () => {} : console.log;
}
