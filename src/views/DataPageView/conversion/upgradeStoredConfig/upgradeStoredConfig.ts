import { isPlainObject, objectValuesMap } from "@avandar/utils";
import { CURRENT_SCHEMA_VERSION } from "@/views/DataPagesApp/AvaPage/migrations/config";
import { getVersionFromAvaPageData } from "@/views/DataPagesApp/AvaPage/migrations/getVersionFromAvaPageData";
import { DataVizFilters } from "@/views/DataPagesApp/AvaPage/pblocks/DataVizPBlock/DataVizPBlock/DataVizFilters/DataVizFilters";
import { upgradeAvaPageData } from "@/views/DataPagesApp/AvaPage/utils/upgradeAvaPageData";
import type { ConversionChange } from "../ConversionChange.types";
import type {
  AvaPageData,
  AvaPageGenericData,
} from "@/views/DataPagesApp/AvaPage/AvaPage.types";

/** A saved Puck block with no assumptions about its type or schema version. */
export type GenericBlock = AvaPageGenericData["content"][number];

type StoredPage = AvaPageGenericData & {
  zones: Record<string, GenericBlock[]> | undefined;
};

type LegacyChartVersion = 0 | 1 | 2;

type NestedUpgradeContext = {
  changes: ConversionChange[];
};

function _isBlockArray(value: unknown): value is GenericBlock[] {
  return (
    Array.isArray(value) &&
    value.every((block: unknown) => {
      return (
        isPlainObject(block) &&
        typeof block.type === "string" &&
        isPlainObject(block.props) &&
        typeof block.props.id === "string"
      );
    })
  );
}

function _isZoneRecord(
  value: unknown,
): value is Record<string, GenericBlock[]> {
  return isPlainObject(value) && Object.values(value).every(_isBlockArray);
}

function _readStoredPage(config: unknown): StoredPage {
  if (
    !isPlainObject(config) ||
    !isPlainObject(config.root) ||
    !_isBlockArray(config.content)
  ) {
    throw new Error("The saved page needs a root and an array of blocks.");
  }
  const { props, ...rootFields } = config.root;
  // Puck also accepts legacy pages with the root props stored inline.
  const rootProps = props === undefined ? rootFields : props;
  if (!isPlainObject(rootProps)) {
    throw new Error("The saved page has invalid root properties.");
  }
  const { schemaVersion, title } = rootProps;
  if (schemaVersion !== undefined && typeof schemaVersion !== "number") {
    throw new Error("The saved page has an invalid schema version.");
  }
  const { zones } = config;
  if (zones !== undefined && !_isZoneRecord(zones)) {
    throw new Error("The saved page has an invalid detached block area.");
  }
  return {
    root: {
      ...(props === undefined ? {} : rootFields),
      props: {
        ...rootProps,
        title: typeof title === "string" ? title : "",
        schemaVersion,
      },
    },
    content: config.content,
    zones,
  };
}

function _hasLegacySeriesKey({
  vizType,
  vizConfig,
}: Readonly<{
  vizType: unknown;
  vizConfig: Record<string, unknown>;
}>): boolean {
  // Pie, funnel, and table have no fields that distinguish their v2 form.
  let oldSeriesKey: unknown;
  switch (vizType) {
    case "radar":
      oldSeriesKey = vizConfig.valueKey;
      break;
    case "bar":
    case "line":
    case "area":
    case "scatter":
    case "bubble":
      oldSeriesKey = vizConfig.yAxisKey;
      break;
    default:
      return false;
  }
  return typeof oldSeriesKey === "string" && oldSeriesKey.length > 0;
}

function _getLegacyChartVersion(
  props: Readonly<GenericBlock["props"]>,
): LegacyChartVersion | undefined {
  const { nlQuery, vizType, vizConfig } = props;
  if (
    nlQuery === undefined &&
    vizType === undefined &&
    vizConfig === undefined
  ) {
    return typeof props.prompt === "string" && typeof props.sql === "string"
      ? 0
      : undefined;
  }
  if (!isPlainObject(nlQuery)) {
    return undefined;
  }
  if (vizType === undefined && vizConfig === undefined) {
    return typeof nlQuery.prompt === "string" &&
      typeof nlQuery.rawSql === "string" &&
      Array.isArray(nlQuery.generations)
      ? 1
      : undefined;
  }
  if (
    !isPlainObject(vizConfig) ||
    vizConfig.vizType !== vizType ||
    vizConfig.series !== undefined
  ) {
    return undefined;
  }

  return _hasLegacySeriesKey({ vizType, vizConfig }) ? 2 : undefined;
}

function _withSavedFilters(
  options: Readonly<{ block: GenericBlock; saved: GenericBlock }>,
): GenericBlock {
  const { block, saved } = options;
  const { columnBindingVersion } = block.props;
  if (columnBindingVersion !== 0 && columnBindingVersion !== 1) {
    return block;
  }
  const { globalFilterSubscription, localFilters } =
    DataVizFilters.defaultDataVizFilterProps;
  return {
    ...block,
    props: {
      ...block.props,
      globalFilterSubscription:
        saved.props.globalFilterSubscription ?? globalFilterSubscription,
      localFilters: saved.props.localFilters ?? localFilters,
    },
  };
}

function _restoreAndReportFilters(
  options: Readonly<{
    block: GenericBlock;
    saved: GenericBlock;
    context: Readonly<NestedUpgradeContext>;
  }>,
): GenericBlock {
  const { block, saved, context } = options;
  const withFilters = _withSavedFilters({ block, saved });
  if (
    withFilters.props.globalFilterSubscription !==
      saved.props.globalFilterSubscription ||
    withFilters.props.localFilters !== saved.props.localFilters
  ) {
    context.changes.push({
      blockId: saved.props.id,
      kind: "old_form_in_column",
      detail:
        "The chart was stored in an older form. Restoring its missing filter defaults may change how it looks.",
    });
  }
  return withFilters;
}

function _upgradeNestedChart(
  options: Readonly<{
    block: GenericBlock;
    saved: GenericBlock;
    context: Readonly<NestedUpgradeContext>;
  }>,
): GenericBlock {
  const { block, saved, context } = options;
  const { columnBindingVersion, columnBindings, globalFilterTargets } =
    saved.props;
  if (
    (columnBindingVersion !== undefined && columnBindingVersion !== 0) ||
    columnBindings !== undefined ||
    globalFilterTargets !== undefined
  ) {
    // V5 walks enclosing slots and assigns name bindings even when a chart
    // already has saved ID bindings.
    return _restoreAndReportFilters({ block: saved, saved, context });
  }
  const legacyVersion = _getLegacyChartVersion(saved.props);
  if (legacyVersion === undefined) {
    return _restoreAndReportFilters({ block, saved, context });
  }

  // Run the old chart transforms only on charts known to need them. Older
  // page versions can also contain a chart whose settings are already current.
  const {
    content: [upgraded],
  } = upgradeAvaPageData({
    root: {
      props: {
        title: "",
        schemaVersion: legacyVersion === 0 ? undefined : legacyVersion,
      },
    },
    content: [saved],
  });
  if (upgraded === undefined) {
    throw new Error("The chart is missing after upgrading its saved settings.");
  }
  context.changes.push({
    blockId: saved.props.id,
    kind: "old_form_in_column",
    detail:
      "The chart was stored in an older form and may look different after conversion.",
  });
  return _withSavedFilters({ block: upgraded, saved });
}

function _upgradeNestedBlocks(
  options: Readonly<{
    blocks: readonly GenericBlock[];
    savedBlocks: readonly GenericBlock[];
    context: Readonly<NestedUpgradeContext>;
  }>,
): GenericBlock[] {
  const { blocks, savedBlocks, context } = options;
  return blocks.map((block, index) => {
    const saved = savedBlocks[index] ?? block;
    const upgraded =
      block.type === "DataViz"
        ? _upgradeNestedChart({ block, saved, context })
        : block;
    return _upgradeSlots({ block: upgraded, saved, context });
  });
}

function _upgradeSlots<Block extends GenericBlock>(
  options: Readonly<{
    block: Block;
    saved: GenericBlock;
    context: Readonly<NestedUpgradeContext>;
  }>,
): Block {
  const { block, saved, context } = options;
  const { id, ...props } = block.props;
  const upgradedProps = objectValuesMap(props, (value, key) => {
    const savedValue = saved.props[key];
    if (_isBlockArray(value) && _isBlockArray(savedValue) && value.length > 0) {
      return _upgradeNestedBlocks({
        blocks: value,
        savedBlocks: savedValue,
        context,
      });
    }
    return value;
  });
  return { ...block, props: { id, ...upgradedProps } };
}

function _upgradeReadablePage({
  stored,
  version,
}: Readonly<{
  stored: ReturnType<typeof _readStoredPage>;
  version: number | undefined;
}>): Extract<ReturnType<typeof upgradeStoredConfig>, { status: "ready" }> {
  const { root, content, zones } = stored;
  const changes: ConversionChange[] = [];
  const context = { changes };
  // The ordinary page upgrade leaves slot and zone charts alone until V5,
  // which only assigns their binding marker. Read their original props for
  // the shape-specific repairs so that marker cannot hide saved bindings.
  const page = upgradeAvaPageData(
    zones === undefined ? { root, content } : stored,
  );
  const upgradedContent = page.content.map((block, index) => {
    return _upgradeSlots({ block, saved: content[index] ?? block, context });
  });
  if (zones === undefined) {
    return {
      status: "ready",
      page: { ...page, content: upgradedContent },
      version,
      changes,
    };
  }
  const upgradedZones = objectValuesMap(zones, (savedBlocks, key) => {
    return _upgradeNestedBlocks({
      blocks: page.zones?.[key] ?? savedBlocks,
      savedBlocks,
      context,
    });
  });
  return {
    status: "ready",
    // As with the root content, a detached zone can hold any Puck block.
    page: {
      ...page,
      content: upgradedContent,
      zones: upgradedZones,
    } as AvaPageData,
    version,
    changes,
  };
}

/**
 * Reads a saved Puck page for conversion. Returns the upgraded page, its
 * original version, and changes to report, or the reason it cannot be read.
 */
export function upgradeStoredConfig(config: unknown):
  | {
      status: "ready";
      page: AvaPageData;
      version: number | undefined;
      changes: ConversionChange[];
    }
  | { status: "unreadable"; detail: string } {
  try {
    const stored = _readStoredPage(config);
    const { root } = stored;
    const version = getVersionFromAvaPageData({ root });
    if (version !== undefined && version > CURRENT_SCHEMA_VERSION) {
      return {
        status: "unreadable",
        detail: `Schema version ${version} is newer than supported version ${CURRENT_SCHEMA_VERSION}.`,
      };
    }
    return _upgradeReadablePage({ stored, version });
  } catch (error) {
    return {
      status: "unreadable",
      detail: error instanceof Error ? error.message : String(error),
    };
  }
}
