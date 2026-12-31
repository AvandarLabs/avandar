import {
  getManifestIssues,
  makeValidManifest,
} from "@plugin-manifest/PluginManifest/__tests__/PluginManifestSchema.fixtures.ts";
import { PluginManifestSchema } from "@plugin-manifest/PluginManifest/PluginManifestSchema.ts";
import { describe, expect, it } from "vitest";

function _makeAiTool(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    name: "fitRegression",
    description: "Fits a line.",
    parameters: {
      type: "object",
      additionalProperties: false,
      required: ["xColumn"],
      properties: {
        xColumn: { type: "string", description: "The predictor." },
      },
    },
    ...overrides,
  };
}

function _makeManifestWithAiTools(aiTools: unknown[]): Record<string, unknown> {
  const manifest = makeValidManifest();
  manifest.contributes = {
    ...(manifest.contributes as object),
    aiTools,
  };
  return manifest;
}

function _getIssuesForAiTool(
  overrides: Record<string, unknown>,
): Array<{ path: string; message: string }> {
  return getManifestIssues(_makeManifestWithAiTools([_makeAiTool(overrides)]));
}

function _getIssuesForAiToolNames(
  names: string[],
): Array<{ path: string; message: string }> {
  return getManifestIssues(
    _makeManifestWithAiTools(
      names.map((name) => {
        return _makeAiTool({ name });
      }),
    ),
  );
}

function _getIssuesForAiToolProperty({
  property,
  required = [],
}: {
  property: Record<string, unknown>;
  required?: string[];
}): Array<{ path: string; message: string }> {
  return _getIssuesForAiTool({
    parameters: {
      type: "object",
      additionalProperties: false,
      required,
      properties: { xColumn: property },
    },
  });
}

describe("PluginManifestSchema contributes.aiTools", () => {
  it("accepts an ai tool whose parameters are strings", () => {
    const parsed = PluginManifestSchema.parse(
      _makeManifestWithAiTools([_makeAiTool()]),
    );
    expect(parsed.contributes.aiTools[0]?.name).toBe("fitRegression");
  });

  it("defaults aiTools to an empty list", () => {
    const parsed = PluginManifestSchema.parse(makeValidManifest());
    expect(parsed.contributes.aiTools).toEqual([]);
  });

  it.each([
    [
      "a dotted name",
      () => {
        return _getIssuesForAiTool({ name: "fit.regression" });
      },
    ],
    [
      "a duplicate name",
      () => {
        return _getIssuesForAiToolNames(["fitRegression", "fitRegression"]);
      },
    ],
    [
      "an object property",
      () => {
        return _getIssuesForAiToolProperty({ property: { type: "object" } });
      },
    ],
    [
      "an array property",
      () => {
        return _getIssuesForAiToolProperty({ property: { type: "array" } });
      },
    ],
    [
      "a 601-character description",
      () => {
        return _getIssuesForAiTool({ description: "a".repeat(601) });
      },
    ],
    [
      "a 201-character parameter description",
      () => {
        return _getIssuesForAiToolProperty({
          property: {
            type: "string",
            description: "a".repeat(201),
          },
        });
      },
    ],
    [
      "a required entry that is not a property name",
      () => {
        return _getIssuesForAiToolProperty({
          property: { type: "string" },
          required: ["yColumn"],
        });
      },
    ],
    [
      "an enum whose values do not match the property type",
      () => {
        return _getIssuesForAiToolProperty({
          property: { type: "string", enum: [1, 2] },
        });
      },
    ],
  ])("rejects an ai tool with %s", (_label, getIssuesFromCase) => {
    // Anchored to the aiTools path so an unrelated issue cannot satisfy it.
    const paths = getIssuesFromCase().map((issue) => {
      return issue.path;
    });
    expect(
      paths.some((path) => {
        return path.startsWith("contributes.aiTools.");
      }),
    ).toBe(true);
  });

  it("rejects a tool description that is a localization key", () => {
    const issues = _getIssuesForAiTool({ description: "%tool.description%" });
    expect(issues).toEqual([
      {
        path: "contributes.aiTools.0.description",
        message: "must be plain text, not a %key% reference",
      },
    ]);
  });

  it("rejects a parameter description that is a localization key", () => {
    const issues = _getIssuesForAiToolProperty({
      property: { type: "string", description: "%param.description%" },
      required: ["xColumn"],
    });
    expect(issues).toEqual([
      {
        path: "contributes.aiTools.0.parameters.properties.xColumn.description",
        message: "must be plain text, not a %key% reference",
      },
    ]);
  });

  it("accepts an enum whose values match the property type", () => {
    const issues = _getIssuesForAiToolProperty({
      property: { type: "number", enum: [1, 2] },
      required: ["xColumn"],
    });
    expect(issues).toEqual([]);
  });

  it.each([
    ["runQuery", "run_query"],
    ["runquery", "run_query"],
    ["lookupValues", "lookup_values"],
    ["askUser", "ask_user"],
    ["planQuery", "plan_query"],
    ["addDashboardBlock", "add_dashboard_block"],
    ["addDataPageBlock", "add_data_page_block"],
  ])(
    "rejects the tool name %s, which only differs from %s in case and underscores",
    (name, reservedName) => {
      expect(_getIssuesForAiTool({ name })).toEqual([
        {
          path: "contributes.aiTools.0.name",
          message: `ai tool name "${name}" is reserved for the built-in "${reservedName}" tool`,
        },
      ]);
    },
  );

  it("accepts a tool name that only contains a reserved name", () => {
    expect(_getIssuesForAiTool({ name: "runQueryTwice" })).toEqual([]);
  });
});
