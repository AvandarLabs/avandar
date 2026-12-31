const CHART_SQL = `SELECT 'California' AS "state", 42 AS "cases"`;

const DEFAULT_CHART_BLOCK = {
  kind: "DataViz",
  prompt: "Cases by state",
  sql: CHART_SQL,
  vizType: "bar",
};

const STREAM_USAGE = {
  input: 10,
  output: 5,
  cacheRead: 0,
  cacheWrite: 0,
  totalTokens: 15,
  cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 },
};

/** Pi `streamProxy` events for one add_dashboard_block call. */
export function makeAddBlockStream({
  dashboardName,
  block = DEFAULT_CHART_BLOCK,
}: Readonly<{
  dashboardName: string;
  block?: Record<string, unknown>;
}>): string {
  const toolCall = {
    type: "toolCall",
    id: "call-1",
    name: "add_dashboard_block",
    arguments: {
      dashboard: dashboardName,
      block,
      summary: `A block is ready to add to ${dashboardName}.`,
    },
  };
  const events = [
    { type: "start" },
    {
      type: "toolcall_start",
      contentIndex: 0,
      id: "call-1",
      toolName: "add_dashboard_block",
    },
    { type: "toolcall_end", contentIndex: 0, toolCall },
    { type: "done", reason: "toolUse", usage: STREAM_USAGE },
  ];
  return events
    .map((event) => {
      return `data: ${JSON.stringify(event)}\n\n`;
    })
    .join("");
}

/** Pi `streamProxy` events for one rename_dashboard call. */
export function makeRenameDashboardStream(
  options: Readonly<{ callId: string; dashboardName: string; title: string }>,
): string {
  const toolCall = {
    type: "toolCall",
    id: options.callId,
    name: "rename_dashboard",
    arguments: { dashboard: options.dashboardName, title: options.title },
  };
  const events = [
    { type: "start" },
    {
      type: "toolcall_start",
      contentIndex: 0,
      id: options.callId,
      toolName: "rename_dashboard",
    },
    { type: "toolcall_end", contentIndex: 0, toolCall },
    { type: "done", reason: "toolUse", usage: STREAM_USAGE },
  ];
  return events
    .map((event) => {
      return `data: ${JSON.stringify(event)}\n\n`;
    })
    .join("");
}
