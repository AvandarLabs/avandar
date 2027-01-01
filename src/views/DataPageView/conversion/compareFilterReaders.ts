import { isPlainObject, propEq, traverse } from "@avandar/utils";
import { LegacyFilterValues } from "./convertFilters/LegacyFilterValues";
import { getChartFilterEffects } from "./getChartFilterEffects/getChartFilterEffects";
import { reportMissingFilterTargets } from "./reportMissingFilterTargets";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { SourceFields } from "$/models/DataPage/gadgets/GadgetDescriptor.types";
import type { ConversionChange } from "./ConversionChange.types";
import type { DataVizNode } from "@/clients/dataPages/findDataPageTile/findDataPageTile";
import type { Props as DataVizProps } from "@/views/DataPagesApp/AvaPage/pblocks/DataVizPBlock/DataVizPBlock/DataVizPBlock";

type FilterRef = NonNullable<ConversionChange["filterRef"]>;

function _sameFilter({
  a,
  b,
}: Readonly<{ a: FilterRef | undefined; b: FilterRef }>): boolean {
  return (
    a?.scope === b.scope &&
    a.ownerId === b.ownerId &&
    a.id === b.id &&
    a.index === b.index
  );
}

type DatasetTarget = { datasetId: string; columnName: string };
type ReaderOptions = {
  config: unknown;
  fields?: SourceFields;
  document: DataPageDocument.T;
  charts: readonly DataPageDocument.GadgetBlock[];
  gadgets: readonly DataPageDocument.GadgetBlock[];
  changes: readonly ConversionChange[];
  mappings: ReadonlyArray<{ id: string | undefined }>;
  oldNodes: readonly DataVizNode[];
  upgradedNodes: readonly DataVizNode[];
  suppressed: ReadonlySet<object>;
};

function _getKnownDatasets({
  document,
  gadgets,
}: Readonly<Pick<ReaderOptions, "document" | "gadgets">>): Record<
  string,
  string[]
> {
  const allFilters = [
    ...document.filters,
    ...gadgets.flatMap((block) => {
      return block.ownFilters ?? [];
    }),
  ];
  const datasets: Record<string, string[]> = {};
  allFilters.forEach((filter) => {
    return filter.targets.forEach((target) => {
      if ("datasetId" in target) {
        const names = (datasets[target.datasetId] ??= []);
        if (!names.includes(target.columnName)) {
          names.push(target.columnName);
        }
      }
    });
  });
  return datasets;
}

type LocalTargetOptions = Pick<ReaderOptions, "upgradedNodes" | "fields"> & {
  chartIndex: number | undefined;
  datasets: Record<string, string[]>;
  props: Record<string, unknown>;
  name: string;
};

function _getLocalTarget({
  chartIndex,
  upgradedNodes,
  fields,
  datasets,
  props,
  name,
}: Readonly<LocalTargetOptions>): DatasetTarget | undefined {
  let expected: DatasetTarget | undefined;
  if (chartIndex !== undefined && upgradedNodes[chartIndex]) {
    const chartProps = upgradedNodes[chartIndex].props as Record<
      string,
      unknown
    > &
      DataVizProps;
    const reference =
      chartProps.columnBindingVersion === 1 &&
      typeof props.columnId === "string"
        ? { columnId: props.columnId }
        : name
          ? { columnName: name }
          : undefined;
    if (reference) {
      const effect = getChartFilterEffects({
        props: chartProps,
        fields: fields ?? { datasets, caseTypes: {} },
      }).getEffect(reference);
      if (effect.type === "field") {
        expected = effect.target;
      }
    }
  }
  return expected;
}

type PageTargetsOptions = Pick<
  ReaderOptions,
  "fields" | "oldNodes" | "upgradedNodes" | "suppressed"
> & {
  ref: FilterRef;
  props: Record<string, unknown>;
  name: string;
};

function _getPageTargets({
  ref,
  fields,
  name,
  upgradedNodes,
  oldNodes,
  suppressed,
  props,
}: Readonly<PageTargetsOptions>): DatasetTarget[] {
  return ref.scope === "page" && fields && name
    ? upgradedNodes.flatMap(({ props: raw }, index) => {
        const source = oldNodes[index];
        if (source && suppressed.has(source.props)) {
          return [];
        }
        const chartProps = raw as Record<string, unknown> & DataVizProps;
        const subscription = chartProps.globalFilterSubscription;
        if (
          subscription?.mode === "none" ||
          (subscription?.mode === "selected" &&
            !subscription.subscribedFilterIds?.includes(ref.id))
        ) {
          return [];
        }
        const legacy = LegacyFilterValues.readLegacyFilter(
          props,
          ref.ownerId,
          name,
          "page",
        );
        if (!legacy) {
          return [];
        }
        const effects = getChartFilterEffects({
          props: chartProps,
          fields: fields!,
        });
        const reference = effects.getPageFilterReference(legacy.record);
        const effect = reference && effects.getEffect(reference);
        return effect?.type === "field" ? [effect.target] : [];
      })
    : [];
}

type CheckFilterOptions = {
  options: Readonly<ReaderOptions>;
  datasets: Record<string, string[]>;
  mismatches: string[];
  props: Record<string, unknown>;
  ref: FilterRef;
  chartIndex?: number;
};

function _findConvertedFilter({
  options,
  ref,
  chartIndex,
}: Readonly<{
  options: Readonly<ReaderOptions>;
  ref: FilterRef;
  chartIndex: number | undefined;
}>) {
  const { mappings, changes, document, charts } = options;
  const mappedOwner =
    chartIndex === undefined
      ? ref.ownerId
      : (mappings[chartIndex]?.id ?? ref.ownerId);
  const convertedRef = { ...ref, ownerId: mappedOwner };
  const related = changes.filter((change) => {
    return (
      _sameFilter({ a: change.filterRef, b: convertedRef }) ||
      _sameFilter({ a: change.filterRef, b: ref })
    );
  });
  const convertedId =
    related.find((change) => {
      return (
        ref.scope === "local" &&
        change.kind === "id_changed" &&
        change.blockId === mappedOwner
      );
    })?.convertedFilterId ?? ref.id;
  const filters =
    ref.scope === "page"
      ? document.filters
      : (charts.find(propEq("id", mappedOwner))?.ownFilters ?? []);
  const filter = filters.find(propEq("id", convertedId));
  return { filter, related };
}

function _getExpectedTargets(
  context: Readonly<
    Pick<CheckFilterOptions, "options" | "props" | "ref" | "datasets"> & {
      name: string;
      chartIndex: number | undefined;
    }
  >,
) {
  const { options, props, ref, name, chartIndex, datasets } = context;
  const { upgradedNodes, fields, oldNodes, suppressed } = options;
  const expected = _getLocalTarget({
    chartIndex,
    upgradedNodes,
    fields,
    datasets,
    props,
    name,
  });
  const pageExpected = _getPageTargets({
    ref,
    fields,
    name,
    upgradedNodes,
    oldNodes,
    suppressed,
    props,
  });
  const expectedTargets = [...(expected ? [expected] : []), ...pageExpected];
  return { expected, expectedTargets };
}

function _checkFilter({
  options,
  datasets,
  mismatches,
  props,
  ref,
  chartIndex,
}: Readonly<CheckFilterOptions>): void {
  const { suppressed, changes } = options;
  if (suppressed.has(props)) {
    return;
  }
  const { filter, related } = _findConvertedFilter({
    options,
    ref,
    chartIndex,
  });
  const name = typeof props.columnName === "string" ? props.columnName : "";
  const { expected, expectedTargets } = _getExpectedTargets({
    options,
    props,
    ref,
    name,
    chartIndex,
    datasets,
  });
  reportMissingFilterTargets({
    filter,
    related,
    changes,
    ref,
    props,
    chartIndex,
    expected,
    expectedTargets,
    name,
    mismatches,
  });
}

function _compareLocalFilters({
  options,
  datasets,
  mismatches,
}: Readonly<
  Pick<CheckFilterOptions, "options" | "datasets" | "mismatches">
>): void {
  const { oldNodes, suppressed } = options;
  oldNodes.forEach(({ props }, index) => {
    if (
      suppressed.has(props) ||
      typeof props.id !== "string" ||
      !Array.isArray(props.localFilters)
    ) {
      return;
    }
    const ownerId = props.id;
    props.localFilters.forEach((filter: unknown, filterIndex: number) => {
      if (isPlainObject(filter) && typeof filter.id === "string" && filter.id) {
        _checkFilter({
          options,
          datasets,
          mismatches,
          props: filter,
          ref: { scope: "local", ownerId, id: filter.id, index: filterIndex },
          chartIndex: index,
        });
      }
    });
  });
}

/** Compares saved page and chart filters with the converted filter targets. */
export function compareFilterReaders(
  options: Readonly<ReaderOptions>,
): string[] {
  const { config } = options;
  const mismatches: string[] = [];
  const datasets = _getKnownDatasets(options);
  traverse(config, (node) => {
    if (
      !isPlainObject(node) ||
      node.type !== "Filter" ||
      !isPlainObject(node.props)
    ) {
      return;
    }
    const { id, filterId } = node.props;
    if (typeof id === "string" && typeof filterId === "string" && filterId) {
      _checkFilter({
        options,
        datasets,
        mismatches,
        props: node.props,
        ref: { scope: "page", ownerId: id, id: filterId },
      });
    }
  });
  _compareLocalFilters({ options, datasets, mismatches });
  return mismatches;
}
