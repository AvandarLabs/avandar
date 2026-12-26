import { transformProps } from "@puckeditor/core";
import type {
  V3_AvaPageData,
  V3_PBlockPropsRegistry,
  V4_AvaPageData,
  V4_AvaPageRootProps,
  V4_PBlockPropsRegistry,
} from "@/views/DashboardApp/AvaPage/migrations/AvaPageDataMigrationV4/AvaPageDataMigrationV4.types";
import type { AvaPageDataMigration } from "@/views/DashboardApp/AvaPage/migrations/AvaPageDataMigrator";

const SCHEMA_VERSION = 4;

/**
 * Upgrade from dashboard v3 to v4.
 *
 * Adds the per-viz filter fields to every `DataViz` block so existing
 * dashboards keep their visualizations working the same way they did under
 * v3 (subscribe to every dashboard filter, no viz-local filters).
 *
 * V3 had no FilterPBlock opt-out or local-filter mechanism; v4 introduces:
 *   - `globalFilterSubscription`: `{mode: "all" | "selected" | "none",
 *     subscribedFilterIds: string[]}`.
 *   - `localFilters`: viz-only filter controls that don't bleed into the
 *     global filter manager.
 *
 * The downgrade path strips both fields so a v3 reader doesn't choke.
 *
 * Puck's `transformProps` takes one registry for both the props a transform
 * receives and the props it returns. Each transform is therefore typed with
 * the registry of the side it reads (upgrade reads V3 DataViz props and
 * returns V4; downgrade reads V4 and returns V3-compatible props).
 */
export const AvaPageDataMigrationV4 = {
  downgradedVersion: 3,
  upgradedVersion: SCHEMA_VERSION,

  upgrade: (prevData: V3_AvaPageData): V4_AvaPageData => {
    return transformProps<V4_PBlockPropsRegistry, V4_AvaPageRootProps>(
      prevData,
      {
        root: (props) => {
          return {
            ...props,
            schemaVersion: SCHEMA_VERSION,
          };
        },
        DataViz: (props: V3_PBlockPropsRegistry["DataViz"]) => {
          return {
            nlQuery: props.nlQuery,
            vizType: props.vizType,
            vizConfig: props.vizConfig,
            globalFilterSubscription: {
              mode: "all" as const,
              subscribedFilterIds: [],
            },
            localFilters: [],
          };
        },
      },
    ) as V4_AvaPageData;
  },

  downgrade: (currData: V4_AvaPageData): V3_AvaPageData => {
    // The root schemaVersion is set outside the transform: a V4 root
    // transform must return schemaVersion 4, so it cannot emit 3.
    const transformed = transformProps<
      V4_PBlockPropsRegistry,
      V4_AvaPageRootProps
    >(currData, {
      DataViz: (props: V4_PBlockPropsRegistry["DataViz"]) => {
        const {
          globalFilterSubscription: _gfs,
          localFilters: _lf,
          ...rest
        } = props;
        return rest as V4_PBlockPropsRegistry["DataViz"];
      },
    });
    return {
      ...transformed,
      root: {
        ...transformed.root,
        props: { ...transformed.root.props, schemaVersion: 3 },
      },
    } as V3_AvaPageData;
  },
} satisfies AvaPageDataMigration<V3_AvaPageData, V4_AvaPageData>;
