// @ts-check

import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import parseArgs from "../app/parse-args.js";
import versionEverything from "../index.js";

const args = "parseArgs args";
vi.mock("../index.js");
vi.mock("../app/parse-args.js", () => ({
  default: vi.fn().mockImplementation(() => args),
}));

describe("CLI tests", () => {
  /** @type {import("vitest").MockInstance | undefined} */
  let consoleError;
  /** @type {typeof process.exitCode} */
  let originalExitCode;

  beforeEach(() => {
    vi.clearAllMocks();
    originalExitCode = process.exitCode;
  });

  // Runs even when an assertion fails, so a failing test can't leave
  // console.error mocked or a non-zero exit code behind.
  afterEach(() => {
    consoleError?.mockRestore();
    consoleError = undefined;
    process.exitCode = originalExitCode;
  });

  /**
   * Re-import cli.js with versionEverything mocked to reject with `reason`.
   * @param {unknown} reason
   */
  const runCliRejectingWith = async (reason) => {
    vi.resetModules();
    vi.doMock("../index.js", () => ({
      default: vi.fn().mockRejectedValue(reason),
    }));
    vi.doMock("../app/parse-args.js", () => ({
      default: vi.fn().mockImplementation(() => args),
    }));
    consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    await import("../cli.js");
  };

  test("Call VersionEverything", async () => {
    await import("../cli.js");
    expect(versionEverything).toHaveBeenCalledOnce();
    expect(versionEverything).toHaveBeenCalledWith(args);

    expect(parseArgs).toHaveBeenCalledOnce();
    expect(parseArgs).toHaveBeenCalledWith(expect.any(Object));

    expect(process.exitCode).toBe(originalExitCode);
  });

  test("Prints the error message and exits non-zero when versionEverything rejects with an Error", async () => {
    await runCliRejectingWith(new Error("boom"));

    expect(consoleError).toHaveBeenCalledWith("boom");
    expect(process.exitCode).toBe(1);
  });

  test("Prints the rejection reason and exits non-zero when versionEverything rejects with a non-Error", async () => {
    await runCliRejectingWith("string boom");

    expect(consoleError).toHaveBeenCalledWith("string boom");
    expect(process.exitCode).toBe(1);
  });
});
