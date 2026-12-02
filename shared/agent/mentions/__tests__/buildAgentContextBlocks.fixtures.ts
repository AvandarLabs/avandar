import { SqlTableAlias } from "$/models/chat/SqlTableAlias/SqlTableAlias.ts";
import type { AgentGadgetContext } from "$/agent/mentions/AgentGadgetContext.ts";

/** Dashboard UUID shared across context block tests. */
export const DASH_ID = "11111111-1111-4111-8111-111111111111";

/** Dataset UUID shared across context block tests. */
export const DATASET_ID = "22222222-2222-4222-8222-222222222222";

/** Table aliases built for the default dataset fixture. */
export const ALIASES = SqlTableAlias.fromDatasets([
  { id: DATASET_ID, name: "US deaths" },
]);

/** Builds a bar-chart tile fixture for context block tests. */
export function makeTile(
  title: string,
  sql = `SELECT 1`,
): { title: string; chartType: string; sql: string } {
  return { title, chartType: "bar", sql };
}

/** Builds a dashboard gadget context with `tileCount` charts. */
export function makeDashboardGadget(
  name: string,
  tileCount: number,
): AgentGadgetContext {
  return {
    kind: "dashboard",
    ref: { gadgetType: "dashboard", gadgetId: DASH_ID, subId: null },
    name,
    tiles: Array.from({ length: tileCount }, (_, index) => {
      return makeTile(`Chart ${index + 1}`);
    }),
  };
}

/** Default dataset gadget matching `ALIASES[0]`. */
export const DATASET = {
  kind: "dataset",
  ref: { gadgetType: "dataset", gadgetId: DATASET_ID, subId: null },
  name: "US deaths",
} as const satisfies AgentGadgetContext;

/**
 * A stand-in for the conversation's vault: `redactSql` swaps each quoted
 * literal for a placeholder and remembers it, and `maskText` swaps every
 * remembered value in a name for its placeholder.
 */
export function createFakeVault(): {
  values: string[];
  redactSql: (sql: string) => string;
  maskText: (text: string) => string;
} {
  const values: string[] = [];
  return {
    values,
    redactSql: (sql: string): string => {
      return sql.replace(/'([^']*)'/g, (_, value: string) => {
        values.push(value);
        return `'<value ${values.length}>'`;
      });
    },
    maskText: (text: string): string => {
      return values.reduce((masked, value, index) => {
        return masked.split(value).join(`<value ${index + 1}>`);
      }, text);
    },
  };
}

/** A dataset with its own id, distinct for each `index` from 0 to 9. */
export function makeDatasetGadget(
  index: number,
  name: string,
): AgentGadgetContext {
  return {
    kind: "dataset",
    ref: {
      gadgetType: "dataset",
      gadgetId: `4444444${index}-4444-4444-8444-444444444444`,
      subId: null,
    },
    name,
  };
}

/** Builds a dashboard tile mention fixture. */
export function makeTileMention(
  subId: string,
  title: string,
  sql: string,
): AgentGadgetContext {
  return {
    kind: "dashboard_tile",
    ref: { gadgetType: "dashboard_tile", gadgetId: DASH_ID, subId },
    dashboardName: "C",
    tile: makeTile(title, sql),
  };
}

/** An attached dashboard whose only chart filters on `'Springfield'`. */
export const SPRINGFIELD_DASHBOARD: AgentGadgetContext = {
  kind: "dashboard",
  ref: { gadgetType: "dashboard", gadgetId: DASH_ID, subId: null },
  name: "Clinics",
  tiles: [makeTile("Visits", "SELECT * FROM v WHERE city = 'Springfield'")],
};
