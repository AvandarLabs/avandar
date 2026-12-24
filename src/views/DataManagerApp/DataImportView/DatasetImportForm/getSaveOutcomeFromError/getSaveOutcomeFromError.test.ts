import { describe, expect, it } from "vitest";
import { getSaveOutcomeFromError } from "./getSaveOutcomeFromError";

function makeError(cause: unknown): Error {
  return new Error("save failed", { cause });
}

describe("getSaveOutcomeFromError", () => {
  it.each([
    "22P02",
    "23502",
    "23503",
    "23514",
    "42501",
    "42883",
    "P0001",
    "PGRST102",
    "PGRST202",
    "PGRST301",
  ])("reads database code %s as a rejected save", (code) => {
    expect(getSaveOutcomeFromError(makeError({ code }))).toBe("rejected");
  });

  it.each([
    { name: "a duplicate key", error: makeError({ code: "23505" }) },
    { name: "a network failure", error: makeError({ code: "" }) },
    { name: "a gateway body", error: makeError({ message: "Bad gateway" }) },
    { name: "a lost connection", error: makeError({ code: "08006" }) },
    { name: "an unknown commit", error: makeError({ code: "40003" }) },
    { name: "a server shutdown", error: makeError({ code: "57P01" }) },
    { name: "an internal error", error: makeError({ code: "XX000" }) },
    { name: "an API connection error", error: makeError({ code: "PGRST001" }) },
    { name: "a range error", error: makeError({ code: "PGRST103" }) },
    { name: "a bad response header", error: makeError({ code: "PGRST111" }) },
    { name: "a bad response status", error: makeError({ code: "PGRST112" }) },
    { name: "a non-string code", error: makeError({ code: 42501 }) },
    { name: "an error with no cause", error: new Error("parse failed") },
    { name: "a non-error", error: "boom" },
  ])("cannot tell whether the save happened after $name", ({ error }) => {
    expect(getSaveOutcomeFromError(error)).toBe("unknown");
  });
});
