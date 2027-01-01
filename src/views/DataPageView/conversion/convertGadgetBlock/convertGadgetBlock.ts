import { isPlainObject } from "@avandar/utils";
import { z } from "zod";
import { DataPageJson } from "$/models/DataPage/DataPageDocument/DataPageJson";
import { ChartGadgetDescriptor } from "$/models/DataPage/gadgets/ChartGadgetDescriptor/ChartGadgetDescriptor";
import { isWebAddress } from "$/models/DataPage/gadgets/EmbedGadgetDescriptor/EmbedGadgetDescriptor";
import {
  AvaPluginVizConfigSchema,
  UiPluginVizConfigSchema,
} from "$/models/vizs/AvaPluginVizConfig/PluginVizConfigSchemas/PluginVizConfigSchemas";
import { VizConfigSchemas } from "$/models/vizs/UiVizConfig/VizConfigSchemas";
import {
  DEFAULT_MAP_PBLOCK_SETTINGS,
  parseMapPBlockSettings,
} from "@/views/DataPagesApp/AvaPage/pblocks/MapPBlock/parseMapPBlockSettings/parseMapPBlockSettings";
import {
  getEmbedUrlFromValue,
  getIframeHeightFromValue,
  getTableRowsFromText,
} from "@/views/DataPagesApp/AvaPage/utils/legacyBlockContent/legacyBlockContent";
import { readNonBlankBlockText } from "../convertBlocks/convertTextBlock";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { AvaVizConfig } from "$/models/vizs/AvaVizConfig/AvaVizConfig";
import type { Json } from "$/types/database.types";
import type { ConversionChange } from "../ConversionChange.types";
import type { GenericBlock } from "../upgradeStoredConfig/upgradeStoredConfig";

type BlockProps = Readonly<GenericBlock["props"]>;

type GadgetConversion = {
  block: DataPageDocument.GadgetBlock | undefined;
  changes: ConversionChange[];
};

const CHART_VIZ_SCHEMAS: Readonly<
  Record<Exclude<AvaVizConfig.T["vizType"], "plugin">, z.ZodType>
> = {
  table: z.object({}),
  bar: VizConfigSchemas.XYSeriesConfigSchema,
  line: VizConfigSchemas.XYSeriesConfigSchema,
  area: VizConfigSchemas.XYSeriesConfigSchema,
  scatter: VizConfigSchemas.ScatterPlotConfigSchema,
  bubble: VizConfigSchemas.BubbleChartConfigSchema,
  pie: VizConfigSchemas.PieChartConfigSchema,
  funnel: VizConfigSchemas.FunnelChartConfigSchema,
  radar: VizConfigSchemas.RadarChartConfigSchema,
};

function _readChartVizConfig(options: {
  value: unknown;
  isIdKeyed: boolean;
}): Json | undefined {
  const { value, isIdKeyed } = options;
  if (!isPlainObject(value) || !DataPageJson.isJsonValue(value)) {
    return undefined;
  }

  const { vizType } = value;
  if (typeof vizType !== "string") {
    return undefined;
  }
  let schema: z.ZodType | undefined;
  if (vizType === "plugin") {
    schema = isIdKeyed ? AvaPluginVizConfigSchema : UiPluginVizConfigSchema;
  } else if (Object.hasOwn(CHART_VIZ_SCHEMAS, vizType)) {
    schema = CHART_VIZ_SCHEMAS[vizType as keyof typeof CHART_VIZ_SCHEMAS];
  }

  // Check the drawable fields but keep the full config, including styling.
  return schema?.safeParse(value).success ? (value as Json) : undefined;
}

function _convertChart(options: {
  props: BlockProps;
  id: string;
}): GadgetConversion {
  const { props, id } = options;
  const { nlQuery, columnBindingVersion, columnBindings } = props;
  const sql =
    isPlainObject(nlQuery) && typeof nlQuery.rawSql === "string"
      ? nlQuery.rawSql
      : "";
  const question = isPlainObject(nlQuery)
    ? readNonBlankBlockText(nlQuery.prompt)
    : undefined;
  const query = { sql, ...(question === undefined ? {} : { question }) };

  const isIdKeyed = columnBindingVersion === 1;
  const vizConfig = _readChartVizConfig({ value: props.vizConfig, isIdKeyed });
  const table = { vizType: "table" };
  let columns = { keyedBy: "columnName", vizConfig: vizConfig ?? table };
  let isUnreadable = vizConfig === undefined;
  if (isIdKeyed) {
    const registry = DataPageJson.isJsonValue(columnBindings)
      ? (columnBindings as Json)
      : undefined;
    const idColumns = {
      keyedBy: "columnId",
      vizConfig: vizConfig ?? table,
      registry,
    };
    if (ChartGadgetDescriptor.open({ query, columns: idColumns })) {
      columns = idColumns;
    } else {
      columns = { keyedBy: "columnName", vizConfig: table };
      isUnreadable = true;
    }
  }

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
  const { heightPx, mapId, ...settings } =
    parseMapPBlockSettings(props) ?? DEFAULT_MAP_PBLOCK_SETTINGS;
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
    delimiter: delimiter === "tab" || delimiter === "pipe" ? delimiter : "comma",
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
