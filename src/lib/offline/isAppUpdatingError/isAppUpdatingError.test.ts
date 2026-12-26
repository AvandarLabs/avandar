import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isAppUpdatingError } from "@/lib/offline/isAppUpdatingError/isAppUpdatingError";

function _makeApiError(options: {
  code: string;
  message: string;
  hint?: string;
}): Error {
  return Object.assign(new Error(options.message), {
    code: options.code,
    hint: options.hint ?? "",
  });
}

const MAIN_TABLE_IS_MISSING = _makeApiError({
  code: "PGRST205",
  message: "Could not find the table 'public.dashboards' in the schema cache",
});

describe("isAppUpdatingError", () => {
  beforeEach(() => {
    vi.stubEnv("DEV", false);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("is false on a development server, whose database may be behind", () => {
    vi.stubEnv("DEV", true);

    expect(isAppUpdatingError(MAIN_TABLE_IS_MISSING)).toBe(false);
  });

  it("recognizes the main table missing from the API's list", () => {
    expect(isAppUpdatingError(MAIN_TABLE_IS_MISSING)).toBe(true);
  });

  it("recognizes the main table missing from the database", () => {
    const error = _makeApiError({
      code: "42P01",
      message: 'relation "public.dashboards" does not exist',
    });

    expect(isAppUpdatingError(error)).toBe(true);
  });

  it("ignores another missing table, even if the hint suggests the main one", () => {
    const error = _makeApiError({
      code: "PGRST205",
      message: "Could not find the table 'public.widgets' in the schema cache",
      hint: "Perhaps you meant the table 'public.dashboards'",
    });

    expect(isAppUpdatingError(error)).toBe(false);
  });

  it("ignores a missing table whose name only starts like the main one", () => {
    const error = _makeApiError({
      code: "PGRST205",
      message:
        "Could not find the table 'public.dashboards__notes' in the schema cache",
    });

    expect(isAppUpdatingError(error)).toBe(false);
  });

  it("ignores a table whose name extends the main table with a dollar sign", () => {
    const error = _makeApiError({
      code: "PGRST205",
      message:
        "Could not find the table 'public.dashboards$archive' in the schema cache",
    });
    expect(isAppUpdatingError(error)).toBe(false);
  });

  it("ignores a relation whose quoted name continues after the main table", () => {
    const error = _makeApiError({
      code: "42P01",
      message: 'relation "public.dashboards"archive" does not exist',
    });
    expect(isAppUpdatingError(error)).toBe(false);
  });

  it("ignores a message associated with a different missing-table code", () => {
    const error = _makeApiError({
      code: "42P01",
      message:
        "Could not find the table 'public.dashboards' in the schema cache",
    });
    expect(isAppUpdatingError(error)).toBe(false);
  });

  it("ignores a non-string message whose coercion throws", () => {
    const message = {
      toString: () => {
        throw new Error("coercion failed");
      },
    };
    expect(isAppUpdatingError({ code: "PGRST205", message })).toBe(false);
  });

  it("ignores an error whose properties throw when read", () => {
    const error = {
      get code(): never {
        throw new Error("getter failed");
      },
      message: "public.dashboards",
    };
    expect(isAppUpdatingError(error)).toBe(false);
    const proxy = new Proxy(
      {},
      {
        has: () => {
          throw new Error("trap failed");
        },
      },
    );
    expect(isAppUpdatingError(proxy)).toBe(false);
  });

  it.each([
    ["a network failure", new TypeError("Failed to fetch")],
    [
      "a server that is not ready",
      _makeApiError({
        code: "PGRST002",
        message: "Could not query the database for the schema cache. Retrying.",
      }),
    ],
    [
      "refused access",
      _makeApiError({
        code: "42501",
        message: "permission denied for table dashboards",
      }),
    ],
    ["a missing error", undefined],
    ["a plain string", "public.dashboards"],
  ])("ignores %s", (_name, error) => {
    expect(isAppUpdatingError(error)).toBe(false);
  });

  it("is off in the desktop app", () => {
    vi.stubGlobal("window", { __AVA_PLATFORM__: "desktop" });

    expect(isAppUpdatingError(MAIN_TABLE_IS_MISSING)).toBe(false);
  });
  it("is off before the desktop marker arrives", () => {
    vi.stubGlobal("window", { __electrobunWebviewId: 1 });
    expect(isAppUpdatingError(MAIN_TABLE_IS_MISSING)).toBe(false);
  });

});
