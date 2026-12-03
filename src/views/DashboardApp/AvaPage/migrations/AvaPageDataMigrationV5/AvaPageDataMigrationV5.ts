import { propEq } from "@avandar/utils";
import { AvaVizConfigs } from "$/models/vizs/AvaVizConfig/AvaVizConfigs/AvaVizConfigs";
import { transformAvaPageProps } from "../../utils/makeTraversalConfigFromAvaPageData/transformAvaPageProps";
import type { AvaPageDataMigration } from "../AvaPageDataMigrator";
import type {
  V4_AvaPageData,
  V5_AvaPageData,
  V5_AvaPageRootProps,
  V5_PBlockPropsRegistry,
} from "./AvaPageDataMigrationV5.types";

function _assertGlobalFilterTargetsDowngradeable(
  props: Extract<
    V5_PBlockPropsRegistry["DataViz"],
    { columnBindingVersion: 1 }
  >,
): void {
  Object.values(props.globalFilterTargets).forEach((target) => {
    if (target.kind !== "columnId") {
      return;
    }
    const column = props.columnBindings.columns.find(
      propEq("id", target.columnId),
    );
    if (!column) {
      throw new Error(
        "Cannot downgrade DataViz: a global filter has no persisted binding",
      );
    }
    if (column.name !== target.authoringColumnName) {
      throw new Error(
        "Cannot downgrade DataViz: a global filter alias cannot be represented in v4",
      );
    }
  });
}

function _downgradeChart(
  props: V5_PBlockPropsRegistry["DataViz"],
): Record<string, unknown> {
  if (props.columnBindingVersion === 0) {
    const { columnBindingVersion: _version, ...legacy } = props;
    return legacy;
  }
  _assertGlobalFilterTargetsDowngradeable(props);
  const {
    columnBindingVersion: _version,
    columnBindings,
    globalFilterTargets: _globalFilterTargets,
    ...rest
  } = props;
  const uiVizConfigConversion = AvaVizConfigs.toUiVizConfig({
    config: props.vizConfig,
    columns: columnBindings.columns,
  });
  if (uiVizConfigConversion.issues.length) {
    throw new Error(
      "Cannot downgrade DataViz: a chart column has no persisted binding",
    );
  }
  const localFilters = props.localFilters.map(({ columnId, ...filter }) => {
    const column = columnBindings.columns.find(propEq("id", columnId));
    if (!column) {
      throw new Error(
        "Cannot downgrade DataViz: a local filter has no persisted binding",
      );
    }
    return { ...filter, columnName: column.name };
  });
  return { ...rest, vizConfig: uiVizConfigConversion.config, localFilters };
}

/**
 * Moves a saved dashboard between schema versions 4 and 5.
 * `upgradeAvaPageData` registers it with `AvaPageDataMigrator`, which
 * upgrades every saved dashboard before it is used. The upgrade marks each
 * DataViz block as version 0 without running its query, so its column names
 * bind to column IDs later, when the chart renders or the dashboard is saved.
 * The downgrade writes column IDs back as names and throws when it cannot.
 */
export const AvaPageDataMigrationV5 = {
  downgradedVersion: 4,
  upgradedVersion: 5,
  upgrade: (data: V4_AvaPageData): V5_AvaPageData => {
    return transformAvaPageProps<V5_PBlockPropsRegistry, V5_AvaPageRootProps>({
      data: data as unknown as V5_AvaPageData,
      transforms: {
        root: (props) => {
          return { ...props, schemaVersion: 5 };
        },
        DataViz: (props) => {
          return {
            ...props,
            columnBindingVersion: 0,
          } as V5_PBlockPropsRegistry["DataViz"];
        },
      },
    }) as V5_AvaPageData;
  },
  downgrade: (data: V5_AvaPageData): V4_AvaPageData => {
    return transformAvaPageProps<V5_PBlockPropsRegistry, V5_AvaPageRootProps>({
      data: data,
      transforms: {
        root: (props) => {
          return {
            ...props,
            schemaVersion: 4,
          } as unknown as V5_AvaPageRootProps;
        },
        DataViz: (props) => {
          return _downgradeChart(props) as V5_PBlockPropsRegistry["DataViz"];
        },
      },
    }) as unknown as V4_AvaPageData;
  },
} satisfies AvaPageDataMigration<V4_AvaPageData, V5_AvaPageData>;
