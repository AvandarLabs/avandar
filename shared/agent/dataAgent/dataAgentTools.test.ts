import { RESERVED_AI_TOOL_NAMES } from "@avandar/plugin-manifest";
import { propEq } from "@avandar/utils";
import { describe, expect, it } from "vitest";
import {
  ADD_DASHBOARD_BLOCK_TOOL,
  ADD_DASHBOARD_BLOCK_TOOL_V7,
} from "$/agent/dataAgent/dashboardAgentTools.ts";
import {
  DASHBOARD_MAP_PROMPT_IDS,
  DATA_AGENT_PROMPT_ID,
  DATA_AGENT_PROMPT_IDS,
  DATA_AGENT_TOOLS,
  DATA_AGENT_TOOLS_BY_PROMPT_ID,
  MAPLESS_DATA_AGENT_PROMPT_ID,
  PLUGIN_TOOL_PROMPT_IDS,
} from "$/agent/dataAgent/dataAgentTools.ts";

function _namesOf(promptId: (typeof DATA_AGENT_PROMPT_IDS)[number]): string[] {
  return DATA_AGENT_TOOLS_BY_PROMPT_ID[promptId].map((tool) => {
    return tool.name;
  });
}

/** The `block` fields a version's `add_dashboard_block` takes, if served. */
function _blockPropertiesOf(
  promptId: (typeof DATA_AGENT_PROMPT_IDS)[number],
): Record<string, unknown> | undefined {
  const tool = DATA_AGENT_TOOLS_BY_PROMPT_ID[promptId].find(
    propEq("name", ADD_DASHBOARD_BLOCK_TOOL.name),
  );
  return (
    tool?.parameters as
      | { properties?: { block?: { properties?: Record<string, unknown> } } }
      | undefined
  )?.properties?.block?.properties;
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

  it("gives v6 the dashboard tool last without position", () => {
    expect(_namesOf("data-agent-v6")).toEqual([
      "run_query",
      "lookup_values",
      "ask_user",
      ADD_DASHBOARD_BLOCK_TOOL.name,
    ]);
    expect(_blockPropertiesOf("data-agent-v6")).not.toHaveProperty("position");
  });

  it.each(["data-agent-v8", "data-agent-v9"] as const)(
    "gives %s positioned add_dashboard_block and rename_dashboard",
    (promptId) => {
      expect(_namesOf(promptId)).toEqual([
        "run_query",
        "lookup_values",
        "ask_user",
        "add_dashboard_block",
        "rename_dashboard",
      ]);
      expect(_blockPropertiesOf(promptId)).toHaveProperty("position");
    },
  );

  it("keeps v7 without position or rename_dashboard, which its tabs cannot run", () => {
    expect(_namesOf("data-agent-v7")).not.toContain("rename_dashboard");
    expect(_blockPropertiesOf("data-agent-v7")).not.toHaveProperty("position");
  });

  it("offers Map blocks only in the versions that list saved maps", () => {
    const mapPromptIds = DATA_AGENT_PROMPT_IDS.filter((promptId) => {
      return "mapId" in (_blockPropertiesOf(promptId) ?? {});
    });

    expect(mapPromptIds).toEqual(DASHBOARD_MAP_PROMPT_IDS);
    expect(DASHBOARD_MAP_PROMPT_IDS).toContain(DATA_AGENT_PROMPT_ID);
    expect(DASHBOARD_MAP_PROMPT_IDS).not.toContain(
      MAPLESS_DATA_AGENT_PROMPT_ID,
    );
  });

  it("keeps v6's add_dashboard_block schema free of Map and mapId", () => {
    const serialized = JSON.stringify(ADD_DASHBOARD_BLOCK_TOOL.parameters);

    expect(serialized).not.toContain('"Map"');
    expect(serialized).not.toContain('"mapId"');
  });

  it("defaults to data-agent-v9 and offers plugin tools with it", () => {
    expect(DATA_AGENT_PROMPT_ID).toBe("data-agent-v9");
    expect(PLUGIN_TOOL_PROMPT_IDS).toContain("data-agent-v9");
    expect(PLUGIN_TOOL_PROMPT_IDS).toContain("data-agent-v8");
  });

  it("includes Map and mapId on v7's add_dashboard_block", () => {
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
