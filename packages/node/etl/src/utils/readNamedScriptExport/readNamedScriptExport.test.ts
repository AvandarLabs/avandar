import { readNamedScriptExport } from "@etl/utils/readNamedScriptExport/readNamedScriptExport";
import { describe, expect, it } from "vitest";

const SIGNATURE = "(record, context) => value";

function exampleScript(): string {
  return "example";
}

describe("readNamedScriptExport", () => {
  it("returns the function exported under the file's base name", () => {
    expect(
      readNamedScriptExport({
        module: { exampleScript, other: 1 },
        absolutePath: "/pipelines/mappers/exampleScript.ts",
        signature: SIGNATURE,
      }),
    ).toBe(exampleScript);
  });

  it("refuses a module whose export under the file's base name is not a function", () => {
    expect(() => {
      return readNamedScriptExport({
        module: { exampleScript: 1 },
        absolutePath: "/pipelines/mappers/exampleScript.ts",
        signature: SIGNATURE,
      });
    }).toThrow(
      "/pipelines/mappers/exampleScript.ts must export a function named exampleScript: (record, context) => value.",
    );
  });

  it("refuses a module that only has a default export", () => {
    expect(() => {
      return readNamedScriptExport({
        module: { default: exampleScript },
        absolutePath: "/pipelines/mappers/exampleScript.ts",
        signature: SIGNATURE,
      });
    }).toThrow(
      "/pipelines/mappers/exampleScript.ts must export a function named exampleScript: (record, context) => value.",
    );
  });

  it("refuses a file whose base name is not a valid identifier", () => {
    expect(() => {
      return readNamedScriptExport({
        module: { exampleScript },
        absolutePath: "/pipelines/mappers/exampleScript.mapper.ts",
        signature: SIGNATURE,
      });
    }).toThrow(
      "/pipelines/mappers/exampleScript.mapper.ts: the script's file name must be a valid identifier, such as socrataDomains.ts.",
    );
  });

  it("refuses a file named default, since a default export is not read", () => {
    expect(() => {
      return readNamedScriptExport({
        module: { default: exampleScript },
        absolutePath: "/pipelines/mappers/default.ts",
        signature: SIGNATURE,
      });
    }).toThrow(
      "/pipelines/mappers/default.ts: the script's file name must be a valid identifier, such as socrataDomains.ts.",
    );
  });
});
