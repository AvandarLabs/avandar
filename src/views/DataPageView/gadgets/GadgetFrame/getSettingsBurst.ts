import type { Json } from "$/types/database.types";

type Change = { path: string[]; before: unknown; after: unknown };

function changedLeaves({
  before,
  after,
  path = [],
}: {
  before: unknown;
  after: unknown;
  path?: string[];
}): Change[] {
  if (Object.is(before, after)) {
    return [];
  }
  const beforeObject = before !== null && typeof before === "object";
  const afterObject = after !== null && typeof after === "object";
  if (
    (beforeObject || afterObject) &&
    (before === undefined || beforeObject) &&
    (after === undefined || afterObject)
  ) {
    if (
      beforeObject &&
      afterObject &&
      Array.isArray(before) !== Array.isArray(after)
    ) {
      return [{ path, before, after }];
    }
    const previous = (before ?? {}) as Record<string, unknown>;
    const nextFields = (after ?? {}) as Record<string, unknown>;
    return Object.keys({ ...previous, ...nextFields }).flatMap((key) => {
      return changedLeaves({
        before: previous[key],
        after: nextFields[key],
        path: [...path, key],
      });
    });
  }
  return [{ path, before, after }];
}

function _getChangeBurst(change: Change): string | undefined {
  const { path } = change;
  const textValue = (value: unknown) => {
    return value === undefined || typeof value === "string";
  };
  if (
    path.length === 1 &&
    path[0] === "unit" &&
    textValue(change.before) &&
    textValue(change.after)
  ) {
    return "settings:unit";
  }
  const field = path.at(-1);
  if (path[0] !== "columns" || path[1] !== "vizConfig" || !field) {
    return undefined;
  }
  const textField =
    ["label", "color", "labelColor", "tickColor", "stackId"].includes(field) &&
    textValue(change.before) &&
    textValue(change.after);
  const numericValue = (value: unknown) => {
    return textValue(value) || typeof value === "number";
  };
  const axisNumber =
    path.length === 5 &&
    path[2] === "chartStyle" &&
    ["xAxis", "yAxis"].includes(path[3]!) &&
    ["min", "max", "tickInterval", "tickAngle"].includes(field);
  const seriesNumber =
    path.length === 5 &&
    path[2] === "series" &&
    ["strokeWidth", "fillOpacity"].includes(field);
  if (
    textField ||
    ((axisNumber || seriesNumber) &&
      numericValue(change.before) &&
      numericValue(change.after))
  ) {
    return `settings:${JSON.stringify(path)}`;
  }
  return undefined;
}

/** Identifies edits that should be grouped in the gadget undo history. */
export function getSettingsBurst({
  before,
  after,
}: {
  before: Json;
  after: Json;
}): string | undefined {
  // Reconciliation can refresh registry metadata along with a presentation
  // edit.
  const changes = changedLeaves({ before, after }).filter((change) => {
    return !(change.path[0] === "columns" && change.path[1] === "registry");
  });
  if (changes.length !== 1) {
    return undefined;
  }
  const change = changes[0]!;
  return _getChangeBurst(change);
}
