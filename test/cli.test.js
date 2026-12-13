// @ts-check

import { beforeEach, describe, expect, test, vi } from "vitest";
import parseArgs from "../app/parse-args.js";
import versionEverything from "../index.js";

const args = "parseArgs args";
vi.mock("../index.js");
vi.mock("../app/parse-args.js", () => ({
  default: vi.fn().mockImplementation(() => args),
}));

describe("CLI tests", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test("Call VersionEverything", async () => {
    await import("../cli.js");
    expect(versionEverything).toHaveBeenCalledOnce();
    expect(versionEverything).toHaveBeenCalledWith(args);

    expect(parseArgs).toHaveBeenCalledOnce();
    expect(parseArgs).toHaveBeenCalledWith(expect.any(Object));
  });

  test("Prints the error message and exits non-zero when versionEverything rejects with an Error", async () => {
    vi.resetModules();
    vi.doMock("../index.js", () => ({
      default: vi.fn().mockRejectedValue(new Error("boom")),
    }));
    vi.doMock("../app/parse-args.js", () => ({
      default: vi.fn().mockImplementation(() => args),
    }));
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});

    await import("../cli.js");

    expect(consoleError).toHaveBeenCalledWith("boom");
    expect(process.exitCode).toBe(1);
    consoleError.mockRestore();
    process.exitCode = 0;
  });

  test("Prints the rejection reason and exits non-zero when versionEverything rejects with a non-Error", async () => {
    vi.resetModules();
    vi.doMock("../index.js", () => ({
      default: vi.fn().mockRejectedValue("string boom"),
    }));
    vi.doMock("../app/parse-args.js", () => ({
      default: vi.fn().mockImplementation(() => args),
    }));
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});

    await import("../cli.js");

    expect(consoleError).toHaveBeenCalledWith("string boom");
    expect(process.exitCode).toBe(1);
    consoleError.mockRestore();
    process.exitCode = 0;
  });
});
