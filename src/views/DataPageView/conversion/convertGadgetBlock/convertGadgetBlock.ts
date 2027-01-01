import { isPlainObject } from "@avandar/utils";
import { normalizeSqlForSubquery } from "@avandar/utils/sql";
import { DataPageJson } from "$/models/DataPage/DataPageDocument/DataPageJson";
import { ChartGadgetDescriptor } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor";
import { isWebAddress } from "$/models/DataPage/gadgets/EmbedGadgetDescriptor/EmbedGadgetDescriptor";
import {
  DEFAULT_MAP_PBLOCK_SETTINGS,
  MAP_PBLOCK_HEIGHT_RANGE,
  parseMapPBlockSettings,
} from "@/views/DataPagesApp/AvaPage/pblocks/MapPBlock/parseMapPBlockSettings/parseMapPBlockSettings";
import {
  getEmbedUrlFromValue,
  getIframeHeightFromValue,
  getTableRowsFromText,
} from "@/views/DataPagesApp/AvaPage/utils/legacyBlockContent/legacyBlockContent";
import { readNonBlankBlockText } from "../convertBlocks/convertTextBlock";
import { readSavedChartVizConfig } from "./readSavedChartVizConfig";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { Json } from "$/types/database.types";
import type { ConversionChange } from "../ConversionChange.types";
import type { GenericBlock } from "../upgradeStoredConfig/upgradeStoredConfig";

type BlockProps = Readonly<GenericBlock["props"]>;

type GadgetConversion = {
  block: DataPageDocument.GadgetBlock | undefined;
  changes: ConversionChange[];
};

type ChartQuery = { sql: string; question?: string };

function _readChartColumns({
  props,
  sql,
  query,
}: Readonly<{ props: BlockProps; sql: string; query: ChartQuery }>) {
  const isIdKeyed = props.columnBindingVersion === 1;
  const vizConfig = readSavedChartVizConfig({
    value: props.vizConfig,
    isIdKeyed,
  });
  const table = { vizType: "table" };
  if (isIdKeyed) {
    return _readIdKeyedChartColumns({
      columnBindings: props.columnBindings,
      vizConfig,
      table,
      query,
      sql,
    });
  }
  return {
    columns: { keyedBy: "columnName", vizConfig: vizConfig ?? table },
    isUnreadable: vizConfig === undefined,
    bindingsCleared: false,
  };
}

type ReadIdKeyedChartColumnsOptions = {
  columnBindings: unknown;
  vizConfig: ReturnType<typeof readSavedChartVizConfig>;
  table: { vizType: string };
  query: ChartQuery;
  sql: string;
};

function _clearSavedRegistry(
  registry: Readonly<Record<string, Json | undefined>>,
) {
  return {
    version: registry.version,
    scopeKey: registry.scopeKey,
    sqlKey: "",
    columns: [],
  };
}

function _readIdKeyedChartColumns({
  columnBindings,
  vizConfig,
  table,
  query,
  sql,
}: Readonly<ReadIdKeyedChartColumnsOptions>) {
  const savedRegistry =
    isPlainObject(columnBindings) && DataPageJson.isJsonValue(columnBindings)
      ? (columnBindings as Record<string, Json | undefined>)
      : undefined;
  const idColumns = {
    keyedBy: "columnId",
    vizConfig: vizConfig ?? table,
    registry: savedRegistry,
  };
  if (
    savedRegistry &&
    ChartGadgetDescriptor.open({ query, columns: idColumns })
  ) {
    const currentSqlKey = normalizeSqlForSubquery(sql);
    const shouldClear =
      currentSqlKey === "" || savedRegistry.sqlKey !== currentSqlKey;
    const bindingsCleared =
      shouldClear &&
      Array.isArray(savedRegistry.columns) &&
      savedRegistry.columns.length > 0;
    const columns = shouldClear
      ? {
          ...idColumns,
          registry: _clearSavedRegistry(savedRegistry),
        }
      : idColumns;
    return { columns, isUnreadable: vizConfig === undefined, bindingsCleared };
  }
  return {
    columns: { keyedBy: "columnName", vizConfig: table },
    isUnreadable: true,
    bindingsCleared: false,
  };
}

type GetChartChangesOptions = {
  id: string;
  prompt: unknown;
  sql: string;
  isUnreadable: boolean;
  bindingsCleared: boolean;
};

function _getChartChanges({
  id,
  prompt,
  sql,
  isUnreadable,
  bindingsCleared,
}: Readonly<GetChartChangesOptions>): ConversionChange[] {
  const changes: ConversionChange[] = isUnreadable
    ? [
        {
          blockId: id,
          kind: "chart_settings_unreadable",
          detail:
            "The chart's settings could not be read. It was set to show its query as a table.",
        },
      ]
    : [];
  if (bindingsCleared) {
    changes.push({
      blockId: id,
      kind: "chart_bindings_cleared",
      detail:
        "Saved chart column bindings were cleared because they could not be verified against the current query. Chart settings may need to be reconnected to columns.",
    });
  }
  // The legacy reader hid a chart with an empty question even when it had SQL.
  if (prompt === "" && sql.trim() !== "") {
    changes.push({
      blockId: id,
      kind: "chart_became_visible",
      detail:
        "This chart was hidden because it had an empty question. It will now show results from its saved query.",
    });
  }

  return changes;
}

function _convertChart(options: {
  props: BlockProps;
  id: string;
}): GadgetConversion {
  const { props, id } = options;
  const { nlQuery } = props;
  const sql =
    isPlainObject(nlQuery) && typeof nlQuery.rawSql === "string"
      ? nlQuery.rawSql
      : "";
  const prompt = isPlainObject(nlQuery) ? nlQuery.prompt : undefined;
  const question = readNonBlankBlockText(prompt);
  const query = { sql, ...(question === undefined ? {} : { question }) };

  const { columns, isUnreadable, bindingsCleared } = _readChartColumns({
    props,
    sql,
    query,
  });
  const changes = _getChartChanges({
    id,
    prompt,
    sql,
    isUnreadable,
    bindingsCleared,
  });
  return {
    block: {
      type: "gadget",
      id,
      kind: "chart",
      ...(question === undefined ? {} : { name: question }),
      hideName: true,
      height: 420,
      settings: { query, columns },
    },
    changes,
  };
}

function _convertMap(options: {
  props: BlockProps;
  id: string;
}): GadgetConversion {
  const { props, id } = options;
  const savedHeight = props.heightPx;
  // Page storage uses whole pixels. Leave out-of-range heights for the
  // legacy parser to handle before rounding could bring them into range.
  const roundedHeight =
    typeof savedHeight === "number" &&
    savedHeight >= MAP_PBLOCK_HEIGHT_RANGE.min &&
    savedHeight <= MAP_PBLOCK_HEIGHT_RANGE.max
      ? Math.round(savedHeight)
      : savedHeight;
  const { heightPx, mapId, ...settings } =
    parseMapPBlockSettings({ ...props, heightPx: roundedHeight }) ??
    DEFAULT_MAP_PBLOCK_SETTINGS;
  return {
    block: {
      type: "gadget",
      id,
      kind: "map",
      hideName: true,
      height: heightPx,
      settings: { ...settings, ...(mapId === undefined ? {} : { mapId }) },
    },
    changes: [],
  };
}

function _convertEmbed(options: {
  props: BlockProps;
  id: string;
}): GadgetConversion {
  const { props, id } = options;
  const oldAddress = typeof props.url === "string" ? props.url : "";
  const address = getEmbedUrlFromValue(oldAddress);
  const url = address && isWebAddress(address) ? address : "";
  const name = readNonBlankBlockText(props.title);
  const changes: ConversionChange[] =
    url === ""
      ? [
          {
            blockId: id,
            kind: "web_address",
            detail: `The embed's address is not an HTTP or HTTPS URL: ${JSON.stringify(oldAddress)}.`,
          },
        ]
      : [];
  const height = typeof props.height === "number" ? props.height : NaN;

  return {
    block: {
      type: "gadget",
      id,
      kind: "embed",
      ...(name === undefined ? {} : { name }),
      hideName: true,
      height: Math.round(getIframeHeightFromValue(height)),
      settings: { url },
    },
    changes,
  };
}

function _convertTable(options: {
  props: BlockProps;
  getId: () => string;
}): GadgetConversion {
  const { props, getId } = options;
  const { data, delimiter, hasHeader } = props;
  const rows = getTableRowsFromText({
    data: typeof data === "string" ? data : "",
    delimiter:
      delimiter === "tab" || delimiter === "pipe" ? delimiter : "comma",
  });

  if (rows.length === 0) {
    return { block: undefined, changes: [] };
  }

  return {
    block: {
      type: "gadget",
      id: getId(),
      kind: "static_table",
      hideName: true,
      settings: { rows, hasHeaderRow: hasHeader === true },
    },
    changes: [],
  };
}

/**
 * Converts a saved chart, map, embed, or typed table for `convertBlocks`.
 * Returns any changes for the dry run. A table without rows has no block.
 */
export function convertGadgetBlock(
  options: Readonly<{ block: GenericBlock; getId: () => string }>,
): GadgetConversion {
  const { block, getId } = options;
  const { props } = block;
  switch (block.type) {
    case "DataViz":
      return _convertChart({ props, id: getId() });
    case "Map":
      return _convertMap({ props, id: getId() });
    case "EmbedBlock":
      return _convertEmbed({ props, id: getId() });
    case "TableBlock":
      return _convertTable({ props, getId });
    default:
      return { block: undefined, changes: [] };
  }
}
