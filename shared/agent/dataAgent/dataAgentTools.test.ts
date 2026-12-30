import { RESERVED_AI_TOOL_NAMES } from "@avandar/plugin-manifest";
import { describe, expect, it } from "vitest";
import {
  ADD_DASHBOARD_BLOCK_TOOL,
  ADD_DASHBOARD_BLOCK_TOOL_V7,
  DATA_AGENT_PROMPT_ID,
  DATA_AGENT_PROMPT_IDS,
  DATA_AGENT_TOOLS,
  DATA_AGENT_TOOLS_BY_PROMPT_ID,
  DESCRIBE_COLUMNS_TOOL,
  PLUGIN_TOOL_PROMPT_IDS,
  SAVED_MAP_PROMPT_IDS,
} from "$/agent/dataAgent/dataAgentTools.ts";

function _namesOf(promptId: (typeof DATA_AGENT_PROMPT_IDS)[number]): string[] {
  return DATA_AGENT_TOOLS_BY_PROMPT_ID[promptId].map((tool) => {
    return tool.name;
  });
}

describe("DATA_AGENT_TOOLS", () => {
  it("lists only names that RESERVED_AI_TOOL_NAMES reserves, so no plugin tool can take one", () => {
    expect(RESERVED_AI_TOOL_NAMES).toEqual(
      expect.arrayContaining(
        DATA_AGENT_TOOLS.map((tool) => {
          return tool.name;
        }),
      ),
    );
  });

  it("reserves every built-in tool used by any prompt version", () => {
    const servedNames = Object.values(DATA_AGENT_TOOLS_BY_PROMPT_ID).flatMap(
      (tools) => {
        return tools.map((tool) => {
          return tool.name;
        });
      },
    );

    expect(RESERVED_AI_TOOL_NAMES).toEqual(expect.arrayContaining(servedNames));
  });
});

describe("DATA_AGENT_TOOLS_BY_PROMPT_ID", () => {
  it.each([
    "data-agent-v1",
    "data-agent-v2",
    "data-agent-v3",
    "data-agent-v4",
    "data-agent-v5",
  ] as const)("keeps %s on the three built-in tools", (promptId) => {
    const threeTools = DATA_AGENT_TOOLS.map((tool) => {
      return tool.name;
    });

    expect(_namesOf(promptId)).toEqual(threeTools);
    expect(_namesOf(promptId)).not.toContain(ADD_DASHBOARD_BLOCK_TOOL.name);
  });

  it("gives v6 the dashboard tool last", () => {
    expect(_namesOf("data-agent-v6")).toEqual([
      "run_query",
      "lookup_values",
      "ask_user",
      ADD_DASHBOARD_BLOCK_TOOL.name,
    ]);
  });

  it("keeps v6's add_dashboard_block schema free of Map and mapId", () => {
    const serialized = JSON.stringify(ADD_DASHBOARD_BLOCK_TOOL.parameters);

    expect(serialized).not.toContain('"Map"');
    expect(serialized).not.toContain('"mapId"');
  });

  it("defaults to data-agent-v7", () => {
    expect(DATA_AGENT_PROMPT_ID).toBe("data-agent-v7");
  });

  it("adds describe_columns to v7's tools in v8, and keeps plugin tools and saved maps", () => {
    expect(_namesOf("data-agent-v8")).toEqual([
      ..._namesOf("data-agent-v7"),
      "describe_columns",
    ]);
    expect(PLUGIN_TOOL_PROMPT_IDS).toContain("data-agent-v8");
    expect(SAVED_MAP_PROMPT_IDS).toEqual(["data-agent-v7", "data-agent-v8"]);
  });

  it("lets describe_columns ask about 1 to 12 columns", () => {
    expect(DESCRIBE_COLUMNS_TOOL.parameters).toMatchObject({
      properties: { columns: { minItems: 1, maxItems: 12 } },
    });
  });

  it("includes Map and mapId on v7's add_dashboard_block", () => {
    expect(PLUGIN_TOOL_PROMPT_IDS).toContain("data-agent-v7");
    expect(_namesOf("data-agent-v7")).toEqual([
      "run_query",
      "lookup_values",
      "ask_user",
      ADD_DASHBOARD_BLOCK_TOOL_V7.name,
    ]);
    const serialized = JSON.stringify(ADD_DASHBOARD_BLOCK_TOOL_V7.parameters);
    expect(serialized).toContain('"Map"');
    expect(serialized).toContain('"mapId"');
  });

  it("lists a tool list for every served version", () => {
    expect(Object.keys(DATA_AGENT_TOOLS_BY_PROMPT_ID).sort()).toEqual(
      [...DATA_AGENT_PROMPT_IDS].sort(),
    );
  });
});
