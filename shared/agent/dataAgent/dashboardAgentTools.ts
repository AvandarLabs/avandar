import {
  arr,
  bool,
  int,
  obj,
  oneOf,
  opt,
  str,
  union,
} from "@earendil-works/pi-schema";
import {
  DASHBOARD_BLOCK_KINDS,
  DASHBOARD_BLOCK_KINDS_V6,
  DASHBOARD_VIZ_TYPES,
} from "$/agent/dashboardBlocks/DashboardBlockFields.ts";

/*
 * The data agent's dashboard tools as the model sees them. Each prompt
 * version keeps the schema it shipped with, and `dataAgentTools.ts` says
 * which version serves which.
 */

const DASHBOARD_BLOCK_SHARED_FIELDS = {
  prompt: opt(str({ description: "DataViz: a short chart title." })),
  sql: opt(
    str({
      description:
        "DataViz: one DuckDB SELECT or WITH statement over the aliases.",
    }),
  ),
  vizType: opt(
    oneOf(DASHBOARD_VIZ_TYPES, { description: "DataViz: how to show it." }),
  ),
  text: opt(str({ description: "HeadingBlock or ParagraphBlock text." })),
  level: opt(int({ description: "HeadingBlock: 1 to 4." })),
  align: opt(oneOf(["left", "center", "right"])),
  quote: opt(str({ description: "QuoteBlock: the quotation." })),
  cite: opt(str({ description: "QuoteBlock: who said it." })),
  title: opt(str({ description: "CalloutBlock or Card title." })),
  body: opt(str({ description: "CalloutBlock body." })),
  tone: opt(oneOf(["info", "warning", "neutral"])),
  items: opt(arr(str(), { description: "ListBlock items." })),
  listType: opt(oneOf(["ordered", "unordered"])),
  code: opt(str({ description: "CodeBlock source." })),
  language: opt(str({ description: "CodeBlock language." })),
  data: opt(str({ description: "TableBlock: CSV text." })),
  delimiter: opt(oneOf(["comma", "tab", "pipe"])),
  hasHeader: opt(bool({ description: "TableBlock: first row is a header." })),
};

const DASHBOARD_BLOCK_PARAMETERS = obj({
  kind: oneOf(DASHBOARD_BLOCK_KINDS_V6, {
    description:
      "DataViz for a chart or table from SQL. Every other kind holds text you write.",
  }),
  ...DASHBOARD_BLOCK_SHARED_FIELDS,
});

const DASHBOARD_BLOCK_KIND_WITH_MAP = oneOf(DASHBOARD_BLOCK_KINDS, {
  description:
    "DataViz for a chart or table from SQL. Map for a saved workspace map. Every other kind holds text you write.",
});

const MAP_ID_PARAMETER = opt(
  str({
    description: "Map: exact saved map id from SAVED MAPS DATA.",
  }),
);

const DASHBOARD_BLOCK_PARAMETERS_V7 = obj({
  kind: DASHBOARD_BLOCK_KIND_WITH_MAP,
  ...DASHBOARD_BLOCK_SHARED_FIELDS,
  mapId: MAP_ID_PARAMETER,
});

const ADD_DASHBOARD_BLOCK_PARAMETERS = obj({
  dashboard: str({
    description:
      'The dashboard\'s name exactly as you saw it, or "current" for the dashboard on the current page.',
  }),
  block: DASHBOARD_BLOCK_PARAMETERS,
  summary: str({
    description: "One sentence for the user: what you added, and where.",
  }),
});

const ADD_DASHBOARD_BLOCK_PARAMETERS_V7 = obj({
  dashboard: str({
    description:
      'The dashboard\'s name exactly as you saw it, or "current" for the dashboard on the current page.',
  }),
  block: DASHBOARD_BLOCK_PARAMETERS_V7,
  summary: str({
    description: "One sentence for the user: what you added, and where.",
  }),
});

/** Adds one block to a dashboard (v6 schema without Map). */
export const ADD_DASHBOARD_BLOCK_TOOL = {
  /** Name exposed by `ADD_DASHBOARD_BLOCK_TOOL`. */
  name: "add_dashboard_block",
  /** Label exposed by `ADD_DASHBOARD_BLOCK_TOOL`. */
  label: "Add to dashboard",
  /** Description exposed by `ADD_DASHBOARD_BLOCK_TOOL`. */
  description:
    "Adds one block to a dashboard: a chart or table from SQL, or text you write. The dashboard open in the editor gets it unsaved; any other dashboard gets it after the user confirms a card. Only when the user asks to add something to a dashboard. Returns only what happened, never rows.",
  /** Parameters exposed by `ADD_DASHBOARD_BLOCK_TOOL`. */
  parameters: ADD_DASHBOARD_BLOCK_PARAMETERS,
};

/** Adds one block to a dashboard (v7 schema with saved Map support). */
export const ADD_DASHBOARD_BLOCK_TOOL_V7 = {
  /** Name exposed by `ADD_DASHBOARD_BLOCK_TOOL_V7`. */
  name: "add_dashboard_block",
  /** Label exposed by `ADD_DASHBOARD_BLOCK_TOOL_V7`. */
  label: "Add to dashboard",
  /** Description exposed by `ADD_DASHBOARD_BLOCK_TOOL_V7`. */
  description:
    "Adds one block to a dashboard: a chart or table from SQL, a saved workspace map (kind Map with mapId), or text you write. The dashboard open in the editor gets it unsaved; any other dashboard gets it after the user confirms a card. Only when the user asks to add something to a dashboard. Returns only what happened, never rows.",
  /** Parameters exposed by `ADD_DASHBOARD_BLOCK_TOOL_V7`. */
  parameters: ADD_DASHBOARD_BLOCK_PARAMETERS_V7,
};

const DASHBOARD_BLOCK_POSITION_PARAMETERS = opt(
  union(
    [
      oneOf(["top", "bottom"]),
      obj({
        before: str({
          description:
            "Block token from the current page inventory, such as b1.",
        }),
      }),
      obj({
        after: str({
          description:
            "Block token from the current page inventory, such as b1.",
        }),
      }),
    ],
    {
      description:
        'Optional top-level placement: "top", "bottom", {"before":"bN"}, or {"after":"bN"}.',
    },
  ),
);

const DASHBOARD_BLOCK_PARAMETERS_V8 = obj({
  kind: oneOf(DASHBOARD_BLOCK_KINDS_V6, {
    description:
      "DataViz for a chart or table from SQL. Every other kind holds text you write.",
  }),
  ...DASHBOARD_BLOCK_SHARED_FIELDS,
  position: DASHBOARD_BLOCK_POSITION_PARAMETERS,
});

const DASHBOARD_BLOCK_PARAMETERS_V9 = obj({
  kind: DASHBOARD_BLOCK_KIND_WITH_MAP,
  ...DASHBOARD_BLOCK_SHARED_FIELDS,
  mapId: MAP_ID_PARAMETER,
  position: DASHBOARD_BLOCK_POSITION_PARAMETERS,
});

const ADD_DASHBOARD_BLOCK_PARAMETERS_V8 = obj({
  dashboard: str({
    description:
      'The dashboard\'s name exactly as you saw it, or "current" for the dashboard on the current page.',
  }),
  block: DASHBOARD_BLOCK_PARAMETERS_V8,
  summary: str({
    description: "One sentence for the user: what you added, and where.",
  }),
});

const ADD_DASHBOARD_BLOCK_PARAMETERS_V9 = obj({
  dashboard: str({
    description:
      'The dashboard\'s name exactly as you saw it, or "current" for the dashboard on the current page.',
  }),
  block: DASHBOARD_BLOCK_PARAMETERS_V9,
  summary: str({
    description: "One sentence for the user: what you added, and where.",
  }),
});

/** Adds one block to a dashboard with optional top-level placement (v8). */
export const ADD_DASHBOARD_BLOCK_TOOL_V8 = {
  /** Name exposed by `ADD_DASHBOARD_BLOCK_TOOL_V8`. */
  name: "add_dashboard_block",
  /** Label exposed by `ADD_DASHBOARD_BLOCK_TOOL_V8`. */
  label: "Add to dashboard",
  /** Description exposed by `ADD_DASHBOARD_BLOCK_TOOL_V8`. */
  description:
    "Adds one block to a dashboard at an optional top-level position: a chart or table from SQL, or text you write. The dashboard open in the editor gets it unsaved; any other dashboard gets it after the user confirms a card. Only when the user asks to add something to a dashboard. Returns only what happened, never rows.",
  /** Parameters exposed by `ADD_DASHBOARD_BLOCK_TOOL_V8`. */
  parameters: ADD_DASHBOARD_BLOCK_PARAMETERS_V8,
};

/** v8's placement plus v7's saved Map support (v9). */
export const ADD_DASHBOARD_BLOCK_TOOL_V9 = {
  /** Name exposed by `ADD_DASHBOARD_BLOCK_TOOL_V9`. */
  name: "add_dashboard_block",
  /** Label exposed by `ADD_DASHBOARD_BLOCK_TOOL_V9`. */
  label: "Add to dashboard",
  /** Description exposed by `ADD_DASHBOARD_BLOCK_TOOL_V9`. */
  description:
    "Adds one block to a dashboard at an optional top-level position: a chart or table from SQL, a saved workspace map (kind Map with mapId), or text you write. The dashboard open in the editor gets it unsaved; any other dashboard gets it after the user confirms a card. Only when the user asks to add something to a dashboard. Returns only what happened, never rows.",
  /** Parameters exposed by `ADD_DASHBOARD_BLOCK_TOOL_V9`. */
  parameters: ADD_DASHBOARD_BLOCK_PARAMETERS_V9,
};

const RENAME_DASHBOARD_PARAMETERS = obj({
  dashboard: str({
    description:
      'The dashboard\'s name exactly as you saw it, or "current" for the dashboard on the current page.',
  }),
  title: str({
    description: "The new dashboard title (1 to 200 characters, single line).",
  }),
});

/** Renames a dashboard's title, through the open editor or a card. */
export const RENAME_DASHBOARD_TOOL = {
  /** Name exposed by `RENAME_DASHBOARD_TOOL`. */
  name: "rename_dashboard",
  /** Label exposed by `RENAME_DASHBOARD_TOOL`. */
  label: "Rename dashboard",
  /** Description exposed by `RENAME_DASHBOARD_TOOL`. */
  description:
    "Renames a dashboard's title. The dashboard open in the editor is renamed unsaved; any other dashboard is renamed after the user confirms a card. Only when the user asks to name, title, or rename the dashboard itself (not a section heading).",
  /** Parameters exposed by `RENAME_DASHBOARD_TOOL`. */
  parameters: RENAME_DASHBOARD_PARAMETERS,
};
