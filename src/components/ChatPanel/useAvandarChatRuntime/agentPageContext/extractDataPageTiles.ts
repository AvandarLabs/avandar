import { isPlainObject, isString } from "@avandar/utils";
import { collectDataVizNodes } from "@/clients/dataPages/findDataPageTile/findDataPageTile";
import { upgradeAvaPageData } from "@/views/DataPagesApp/AvaPage/utils/upgradeAvaPageData";
import type { AgentPageTile } from "$/agent/pageContext/AgentPageContext";
import type { DataVizNode } from "@/clients/dataPages/findDataPageTile/findDataPageTile";
import type { AvaPageGenericData } from "@/views/DataPagesApp/AvaPage/AvaPage.types";

function _readTitle(props: Record<string, unknown>): string {
  const nlQuery = isPlainObject(props["nlQuery"]) ? props["nlQuery"] : {};
  const prompt = nlQuery["prompt"];
  const title = isString(prompt) ? prompt.trim() : "";
  return title || "Untitled chart";
}

function _toTile({ props }: DataVizNode): AgentPageTile | undefined {
  const nlQuery = isPlainObject(props["nlQuery"]) ? props["nlQuery"] : {};
  const sql = nlQuery["rawSql"];
  if (!isString(sql) || sql.trim().length === 0) {
    return undefined;
  }
  const vizType = props["vizType"];
  return {
    title: _readTitle(props),
    chartType: isString(vizType) ? vizType : "table",
    sql,
  };
}

/**
 * The charts on a data page, in page order, from its Puck data (the editor's
 * live data or a saved config), at any nesting depth and in legacy zones.
 * The chat runtime's per-turn page block lists these so the agent knows what
 * the open data page shows. Reads defensively: a saved config is JSON of any
 * age, so upgrade it first if it may predate the current schema.
 */
export function extractDataPageTiles(data: unknown): AgentPageTile[] {
  return collectDataVizNodes(data).flatMap((node) => {
    const tile = _toTile(node);
    return tile ? [tile] : [];
  });
}

/**
 * One chart of a data page by its block id, for a mention of that tile.
 * Unlike `extractDataPageTiles`, a chart with no SQL yet is still found,
 * with empty SQL, because the user can see and mention it.
 */
export function extractDataPageTile(
  data: unknown,
  tileId: string,
): AgentPageTile | undefined {
  const node = collectDataVizNodes(data).find(({ props }) => {
    return props["id"] === tileId;
  });
  if (!node) {
    return undefined;
  }
  const nlQuery = isPlainObject(node.props["nlQuery"])
    ? node.props["nlQuery"]
    : {};
  const sql = nlQuery["rawSql"];
  const vizType = node.props["vizType"];
  return {
    title: _readTitle(node.props),
    chartType: isString(vizType) ? vizType : "table",
    sql: isString(sql) ? sql : "",
  };
}

/** A saved config's charts, upgraded first, or none when it cannot be read. */
export function extractSavedDataPageTiles(config: unknown): AgentPageTile[] {
  try {
    return extractDataPageTiles(
      upgradeAvaPageData(config as AvaPageGenericData),
    );
  } catch {
    return [];
  }
}

/** One chart of a saved config, upgraded first. */
export function extractSavedDataPageTile(
  config: unknown,
  tileId: string,
): AgentPageTile | undefined {
  try {
    return extractDataPageTile(
      upgradeAvaPageData(config as AvaPageGenericData),
      tileId,
    );
  } catch {
    return undefined;
  }
}
