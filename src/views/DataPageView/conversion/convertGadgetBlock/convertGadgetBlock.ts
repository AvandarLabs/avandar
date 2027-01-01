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
import { emptyChartSettings } from "../../gadgets/ChartGadget/chartQuestionHelpers/chartQuestionHelpers";
import { ChartBindingConversion } from "../ChartBindingConversion";
import { readNonBlankBlockText } from "../convertBlocks/convertTextBlock";
import { readSavedChartVizConfig } from "./readSavedChartVizConfig";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { ChartGadgetSettings } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor";
import type { SourceFields } from "$/models/DataPage/gadgets/GadgetDescriptor.types";
import type { Json } from "$/types/database.types";
import type { ConversionChange } from "../ConversionChange.types";
import type { GenericBlock } from "../upgradeStoredConfig/upgradeStoredConfig";

type BlockProps = GenericBlock["props"];

type GadgetConversion = {
  block: DataPageDocument.GadgetBlock | undefined;
  changes: ConversionChange[];
};

type ChartQuery = { sql: string; question?: string };
type IdColumns = Extract<
  ChartGadgetSettings["columns"],
  { keyedBy: "columnId" }
>;

type ReadChartColumnsOptions = {
  props: Readonly<BlockProps>;
  sql: string;
  query: ChartQuery;
  id: string;
  fields: SourceFields | undefined;
};

function _readChartColumns({
  props,
  sql,
  query,
  id,
  fields,
}: Readonly<ReadChartColumnsOptions>) {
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
      id,
      fields,
    });
  }
  return {
    columns: { keyedBy: "columnName", vizConfig: vizConfig ?? table },
    isUnreadable: vizConfig === undefined,
    bindingChanges: [],
  };
}

type ReadIdKeyedChartColumnsOptions = {
  columnBindings: unknown;
  vizConfig: ReturnType<typeof readSavedChartVizConfig>;
  table: { vizType: string };
  query: ChartQuery;
  sql: string;
  id: string;
  fields: SourceFields | undefined;
};

function _readIdKeyedChartColumns(
  options: Readonly<ReadIdKeyedChartColumnsOptions>,
) {
  const { columnBindings, vizConfig, table, query, sql, id, fields } = options;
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
    const before = idColumns as IdColumns;
    const { current, matched, registry } = _getCurrentChartRegistry({
      before,
      sql,
      fields,
    });
    return {
      columns: { ...idColumns, registry },
      isUnreadable: vizConfig === undefined,
      bindingChanges: current
        ? []
        : ChartBindingConversion.getChartBindingLoss({
            blockId: id,
            before,
            after: matched,
          }),
    };
  }
  return {
    columns: { keyedBy: "columnName", vizConfig: table },
    isUnreadable: true,
    bindingChanges: [],
  };
}

function _getCurrentChartRegistry({
  before,
  sql,
  fields,
}: Readonly<{
  before: IdColumns;
  sql: string;
  fields: SourceFields | undefined;
}>) {
  const legacySqlKey = normalizeSqlForSubquery(sql);
  const sqlKey = ChartBindingConversion.getChartReaderSqlKey(sql);
  const current =
    legacySqlKey !== "" &&
    (before.registry.sqlKey === legacySqlKey ||
      before.registry.sqlKey === sqlKey);
  const matched = current
    ? before.registry.columns
    : ChartBindingConversion.readMatchedChartColumns({
        registry: before.registry,
        sql,
        fields,
      }).columns;
  const registry = current
    ? { ...before.registry, sqlKey }
    : {
        version: before.registry.version,
        scopeKey: before.registry.scopeKey,
        sqlKey: matched.length ? sqlKey : "",
        columns: matched,
      };
  return { current, matched, registry };
}

function _getChartChanges({
  id,
  isUnreadable,
  bindingChanges,
}: Readonly<{
  id: string;
  isUnreadable: boolean;
  bindingChanges: ConversionChange[];
}>): ConversionChange[] {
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
  changes.push(...bindingChanges);
  return changes;
}

function _convertChart(options: {
  props: Readonly<BlockProps>;
  id: string;
  fields: SourceFields | undefined;
}): GadgetConversion {
  const { props, id, fields } = options;
  const { nlQuery } = props;
  const sql =
    isPlainObject(nlQuery) && typeof nlQuery.rawSql === "string"
      ? nlQuery.rawSql
      : "";
  const prompt = isPlainObject(nlQuery) ? nlQuery.prompt : undefined;
  const chart = {
    type: "gadget",
    id,
    kind: "chart",
    hideName: true,
    height: 420,
  } as const;
  if (prompt === "" && sql.trim() !== "") {
    return _clearChartQuery(chart);
  }
  const question = readNonBlankBlockText(prompt);
  const query = { sql, ...(question === undefined ? {} : { question }) };

  const { columns, isUnreadable, bindingChanges } = _readChartColumns({
    props,
    sql,
    query,
    id,
    fields,
  });
  const changes = _getChartChanges({
    id,
    isUnreadable,
    bindingChanges,
  });
  return {
    block: {
      ...chart,
      ...(question === undefined ? {} : { name: question }),
      settings: { query, columns },
    },
    changes,
  };
}

function _clearChartQuery(
  chart: Omit<DataPageDocument.GadgetBlock, "settings">,
): GadgetConversion {
  // Store the same empty settings the editor uses, with unset keys omitted.
  const settings: Json = JSON.parse(JSON.stringify(emptyChartSettings));
  return {
    block: { ...chart, settings },
    changes: [
      {
        blockId: chart.id,
        kind: "chart_query_removed",
        detail:
          "This chart had no question. Its saved query was removed, leaving an empty chart in its place.",
      },
    ],
  };
}

function _convertMap(options: {
  props: Readonly<BlockProps>;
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
  props: Readonly<BlockProps>;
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
  props: Readonly<BlockProps>;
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
  options: Readonly<{
    block: GenericBlock;
    getId: () => string;
    fields?: SourceFields;
  }>,
): GadgetConversion {
  const { block, getId, fields } = options;
  const { props } = block;
  switch (block.type) {
    case "DataViz":
      return _convertChart({ props, id: getId(), fields });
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
