import type { PluginAiToolDeclaration } from "$/agent/dataAgent/pluginAiTools.types.ts";

/** The one dataset these prompts list. */
export const DATASETS = [
  {
    id: "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa",
    name: "deaths.csv",
    columns: [{ name: "deaths", dataType: "bigint" }],
  },
];

/** A tool a bundled plugin declares. */
export const EPIDEMIOLOGY_TOOL: PluginAiToolDeclaration = {
  pluginId: "avandar.epidemiology",
  permissions: ["data:context", "query:addColumns"],
  name: "fitRegression",
  description: "Fits a regression line through two columns.",
  parameters: {
    type: "object",
    additionalProperties: false,
    required: ["xColumn", "yColumn"],
    properties: {
      xColumn: { type: "string", description: "The predictor column." },
      yColumn: { type: "string", description: "The response column." },
    },
  },
};
