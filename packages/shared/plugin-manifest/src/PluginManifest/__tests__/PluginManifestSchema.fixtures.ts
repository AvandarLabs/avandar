import { PluginManifestSchema } from "@plugin-manifest/PluginManifest/PluginManifestSchema.ts";

/** Builds a valid base manifest object for `PluginManifestSchema` tests. */
export function makeValidManifest(): Record<string, unknown> {
  return {
    id: "avandar.epidemiology",
    name: "%plugin.name%",
    description: "%plugin.description%",
    version: "0.1.0",
    license: "MIT",
    engines: { avandar: "^1" },
    entry: "src/index.tsx",
    icon: "chart-dots",
    permissions: ["data:context"],
    contributes: {
      commands: [
        {
          id: "regression.linear",
          title: "%regression.linear.title%",
          icon: "trending-up",
        },
      ],
      menus: {
        "dataExplorer.toolbar": [
          {
            command: "regression.linear",
            when: { numericColumnCount: { gte: 2 } },
          },
        ],
      },
    },
  };
}

/** Parses `input` and returns path and message issues from the schema. */
export function getManifestIssues(
  input: unknown,
): Array<{ path: string; message: string }> {
  const result = PluginManifestSchema.safeParse(input);
  return result.success
    ? []
    : result.error.issues.map((issue) => {
        return { path: issue.path.join("."), message: issue.message };
      });
}

/** Formats all schema issues for `input` as `"path: message"`. */
export function getManifestIssueMessages(input: unknown): string[] {
  return getManifestIssues(input).map((issue) => {
    return `${issue.path}: ${issue.message}`;
  });
}

const DEFAULT_INTERVAL_OPTIONS = [
  { value: "day", label: "%viz.interval.day%" },
  { value: "week", label: "%viz.interval.week%" },
];

/** Builds a valid vizType entry for `PluginManifestSchema` tests. */
export function makeVizTypeFixture(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    id: "epicurve",
    title: "%viz.epicurve.title%",
    icon: "chart-histogram",
    render: "transform",
    settings: [
      {
        key: "interval",
        label: "%viz.interval%",
        control: { kind: "segmented", options: DEFAULT_INTERVAL_OPTIONS },
      },
    ],
    ...overrides,
  };
}

/** Builds a valid AI tool entry for `PluginManifestSchema` tests. */
export function makeAiToolFixture(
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
