/** Always-on OpenRouter tool catalog for unified chat sessions. */
import { prop, propEq } from "@avandar/utils";
import { makeChatToolConfigFromOptions } from "@sbfn/chat/PostChatMessages/prompt/makeChatToolConfigFromOptions.ts";
import { describe, expect, it } from "vitest";
import {
  DASHBOARD_BLOCK_KINDS,
  DASHBOARD_BLOCK_KINDS_V6,
} from "$/agent/dashboardBlocks/DashboardBlockFields.ts";

describe("makeChatToolConfigFromOptions", () => {
  it("always advertises clarify, generateSql, and addDashboardBlock in that order", () => {
    const config = makeChatToolConfigFromOptions({
      clarificationCapReached: false,
    });
    const tools = config.tools as Array<{ function: { name: string } }>;
    expect(tools.map(prop("function.name"))).toEqual([
      "clarify",
      "generateSql",
      "addDashboardBlock",
    ]);
  });

  it("advertises only the case design tools for case-manager", () => {
    const config = makeChatToolConfigFromOptions({
      clarificationCapReached: false,
      app: "case-manager",
    });
    const tools = config.tools as Array<{ function: { name: string } }>;
    expect(tools.map(prop("function.name"))).toEqual([
      "clarify",
      "proposeCaseType",
      "createCaseTypes",
    ]);
  });

  it("lets proposeCaseType prefill every field of a draft", () => {
    const config = makeChatToolConfigFromOptions({
      clarificationCapReached: false,
      app: "case-manager",
    });
    const tools = config.tools as Array<{
      function: {
        name: string;
        parameters: { properties: Record<string, unknown> };
      };
    }>;
    const propose = tools.find((tool) => {
      return tool.function.name === "proposeCaseType";
    });

    expect(Object.keys(propose?.function.parameters.properties ?? {})).toEqual([
      "name",
      "description",
      "allowManualCreation",
      "sourceDatasets",
      "labelColumnId",
      "attributes",
      "manualEntryAttributes",
      "statuses",
      "defaultStatusName",
    ]);
  });

  it("limits proposed statuses to 12 with palette colors", () => {
    const config = makeChatToolConfigFromOptions({
      clarificationCapReached: false,
      app: "case-manager",
    });
    const tools = config.tools as Array<{
      function: {
        name: string;
        parameters: {
          properties: {
            statuses?: {
              maxItems: number;
              items: {
                required: string[];
                properties: { color: { enum: string[] } };
              };
            };
          };
        };
      };
    }>;
    const statuses = tools.find((tool) => {
      return tool.function.name === "proposeCaseType";
    })?.function.parameters.properties.statuses;

    expect(statuses?.maxItems).toBe(12);
    expect(statuses?.items.required).toEqual(["name", "description"]);
    expect(statuses?.items.properties.color.enum).toEqual([
      "#637c95",
      "#40c057",
      "#228be6",
      "#12b886",
      "#fab005",
      "#fd7e14",
      "#fa5252",
      "#be4bdb",
    ]);
  });

  it("lets proposeCaseType name several source datasets with join keys", () => {
    const config = makeChatToolConfigFromOptions({
      clarificationCapReached: false,
      app: "case-manager",
    });
    const tools = config.tools as Array<{
      function: {
        name: string;
        parameters: {
          properties: {
            sourceDatasets?: {
              type: string;
              items: { required: string[] };
            };
            attributes?: { items: { required: string[] } };
          };
        };
      };
    }>;
    const propose = tools.find((tool) => {
      return tool.function.name === "proposeCaseType";
    });
    const { sourceDatasets, attributes } =
      propose!.function.parameters.properties;

    // An array, so a case type is never confined to a single dataset, and each
    // entry must carry its own join key or the concept cannot be built.
    expect(sourceDatasets?.type).toBe("array");
    expect(sourceDatasets?.items.required).toEqual([
      "datasetId",
      "primaryKeyColumnId",
    ]);
    // Each attribute must say which source it reads from.
    expect(attributes?.items.required).toContain("datasetId");
  });

  it("tells generateSql and DataViz to use schema aliases, not dataset ids", () => {
    const config = makeChatToolConfigFromOptions({
      clarificationCapReached: false,
    });
    const tools = config.tools as Array<{
      function: {
        name: string;
        parameters: { properties: { sql?: { description: string } } };
      };
    }>;
    const generateSql = tools.find((tool) => {
      return tool.function.name === "generateSql";
    });
    const dashboard = tools.find(propEq("function.name", "addDashboardBlock"));
    expect(
      generateSql?.function.parameters.properties.sql?.description,
    ).toContain("aliases");
    expect(
      dashboard?.function.parameters.properties.sql?.description,
    ).toContain("aliases");
    expect(
      dashboard?.function.parameters.properties.sql?.description,
    ).not.toContain("dataset ids");
  });

  it("tells proposeCaseType which column types sum, avg, max, and min need", () => {
    const config = makeChatToolConfigFromOptions({
      clarificationCapReached: false,
      app: "case-manager",
    });
    const tools = config.tools as Array<{
      function: {
        name: string;
        parameters: {
          properties: {
            attributes?: {
              items: {
                properties: { valuePickerRuleType?: { description: string } };
              };
            };
          };
        };
      };
    }>;
    const propose = tools.find((tool) => {
      return tool.function.name === "proposeCaseType";
    });
    const ruleDescription =
      propose?.function.parameters.properties.attributes?.items.properties
        .valuePickerRuleType?.description;

    expect(ruleDescription).toContain(
      "sum and avg need a bigint or double column",
    );
    expect(ruleDescription).toContain(
      "max and min never apply to a boolean column",
    );
  });

  it("lets proposeCaseType mark a field as keeping every value", () => {
    const attributeSchema = _getProposeCaseTypeAttributeSchema();

    expect(attributeSchema?.properties.valueShape?.enum).toEqual([
      "single",
      "list",
      "bucketed_list",
    ]);
    expect(attributeSchema?.required).toContain("valueShape");
  });

  it("lets proposeCaseType keep a field per day, week, month, quarter, or year", () => {
    const attributeSchema = _getProposeCaseTypeAttributeSchema();

    expect(attributeSchema?.properties.bucketGrain?.enum).toEqual([
      "day",
      "week",
      "month",
      "quarter",
      "year",
    ]);
    expect(attributeSchema?.properties.bucketColumnId?.type).toBe("string");
    expect(attributeSchema?.required).not.toContain("bucketGrain");
    expect(attributeSchema?.required).not.toContain("bucketColumnId");
  });

  it("omits Map and mapId from addDashboardBlock for legacy requests", () => {
    const config = makeChatToolConfigFromOptions({
      clarificationCapReached: false,
    });
    const tools = config.tools as Array<{
      function: {
        name: string;
        parameters: {
          properties: {
            kind?: { enum?: readonly string[] };
            mapId?: unknown;
          };
        };
      };
    }>;
    const dashboard = tools.find(propEq("function.name", "addDashboardBlock"));

    expect(dashboard?.function.parameters.properties.kind?.enum).toEqual(
      DASHBOARD_BLOCK_KINDS_V6,
    );
    expect(dashboard?.function.parameters.properties.mapId).toBeUndefined();
  });

  it("adds Map and optional uuid mapId only when supportsDashboardMaps is true", () => {
    const config = makeChatToolConfigFromOptions({
      clarificationCapReached: false,
      supportsDashboardMaps: true,
    });
    const tools = config.tools as Array<{
      function: {
        name: string;
        parameters: {
          properties: {
            kind?: { enum?: readonly string[] };
            mapId?: { type?: string; format?: string };
          };
          required?: readonly string[];
        };
      };
    }>;
    const dashboard = tools.find(propEq("function.name", "addDashboardBlock"));

    expect(tools.map(prop("function.name"))).toEqual([
      "clarify",
      "generateSql",
      "addDashboardBlock",
    ]);
    expect(dashboard?.function.parameters.properties.kind?.enum).toEqual(
      DASHBOARD_BLOCK_KINDS,
    );
    expect(dashboard?.function.parameters.properties.mapId).toMatchObject({
      type: "string",
      format: "uuid",
    });
    expect(dashboard?.function.parameters.required).toEqual(["kind"]);
  });

  it("offers placement and renaming beside Map in an open dashboard editor", () => {
    const config = makeChatToolConfigFromOptions({
      clarificationCapReached: false,
      app: "dashboards",
      dashboardId: "dashboard-1",
      supportsDashboardMaps: true,
    });
    const tools = config.tools as Array<{
      function: {
        name: string;
        parameters: { properties: Record<string, unknown> };
      };
    }>;
    const dashboard = tools.find(propEq("function.name", "addDashboardBlock"));

    expect(tools.map(prop("function.name"))).toEqual([
      "clarify",
      "generateSql",
      "addDashboardBlock",
      "renameDashboard",
    ]);
    expect(dashboard?.function.parameters.properties).toHaveProperty("mapId");
    expect(dashboard?.function.parameters.properties).toHaveProperty(
      "position",
    );
  });
});

type _AttributeSchema = {
  properties: Record<
    string,
    { type?: string; enum?: readonly string[] } | undefined
  >;
  required: readonly string[];
};

function _getProposeCaseTypeAttributeSchema(): _AttributeSchema | undefined {
  const config = makeChatToolConfigFromOptions({
    clarificationCapReached: false,
    app: "case-manager",
  });
  const tools = config.tools as Array<{
    function: {
      name: string;
      parameters: {
        properties: { attributes?: { items: _AttributeSchema } };
      };
    };
  }>;
  return tools.find((tool) => {
    return tool.function.name === "proposeCaseType";
  })?.function.parameters.properties.attributes?.items;
}
