import { useLingui } from "@lingui/react/macro";
import { useQueryClient } from "@tanstack/react-query";
import { useMemo, useRef } from "react";
import { AvaVizConfigs } from "$/models/vizs/AvaVizConfig/AvaVizConfigs/AvaVizConfigs";
import { DataVizFilters } from "@/views/DashboardApp/AvaPage/pblocks/DataVizPBlock/DataVizPBlock/DataVizFilters/DataVizFilters";
import { DataVizPBlock } from "@/views/DashboardApp/AvaPage/pblocks/DataVizPBlock/DataVizPBlock/DataVizPBlock";
import { makeDataVizPBlockStateFromProps } from "@/views/DashboardApp/AvaPage/pblocks/DataVizPBlock/makeDataVizPBlockStateFromProps/makeDataVizPBlockStateFromProps";
import { useGlobalFilterSubscriptionPFieldConfig } from "@/views/DashboardApp/AvaPage/pfields/GlobalFilterSubscriptionPField/useGlobalFilterSubscriptionPFieldConfig";
import { useLocalFiltersPFieldConfig } from "@/views/DashboardApp/AvaPage/pfields/LocalFiltersPField/useLocalFiltersPFieldConfig";
import { useNLQueryPFieldConfig } from "@/views/DashboardApp/AvaPage/pfields/NLQueryPField/useNLQueryPFieldConfig";
import { useVizConfigPFieldConfig } from "@/views/DashboardApp/AvaPage/pfields/VizConfigPField/useVizConfigPFieldConfig";
import { useVizTypePFieldConfig } from "@/views/DashboardApp/AvaPage/pfields/VizTypePField/useVizTypePFieldConfig";
import { DashboardColumnBindingPreparation } from "../../utils/DashboardColumnBindingPreparation/DashboardColumnBindingPreparation";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { StructuredQueryAuth } from "@/clients/queries/runStructuredQuery/runStructuredQuery.types";
import type { AvaPageConfig } from "@/views/DashboardApp/AvaPage/AvaPage.types";
import type { Props as DataVizPBlockProps } from "@/views/DashboardApp/AvaPage/pblocks/DataVizPBlock/DataVizPBlock/DataVizPBlock";
import type { DataVizConfigMemory } from "@/views/DashboardApp/AvaPage/pblocks/DataVizPBlock/makeDataVizPBlockStateFromProps/makeDataVizPBlockStateFromProps";
import type { Field, Fields } from "@puckeditor/core";
import type { RefObject } from "react";

const DEFAULT_VIZ_TYPE = "table" as const;

const defaultProps: DataVizPBlockProps = {
  columnBindingVersion: 1,
  columnBindings: { version: 1, scopeKey: "", sqlKey: "", columns: [] },
  globalFilterTargets: {},
  nlQuery: {
    prompt: "",
    rawSql: "",
    generations: [],
  },
  vizType: DEFAULT_VIZ_TYPE,
  vizConfig: AvaVizConfigs.makeEmptyConfig(DEFAULT_VIZ_TYPE),
  globalFilterSubscription: DataVizFilters.defaultGlobalFilterSubscription,
  localFilters: [],
};

type DataVizPBlockConfigOptions = {
  prepareColumnBindings: (
    props: DataVizPBlockProps & { id: string },
  ) => Promise<DataVizPBlockProps>;
  label: string;
  nlQueryField: Field<DataVizPBlockProps["nlQuery"]>;
  vizConfigField: Field<DataVizPBlockProps["vizConfig"]>;
  globalFilterField: Field<DataVizPBlockProps["globalFilterSubscription"]>;
  localFiltersField: Field<DataVizPBlockProps["localFilters"]>;
  vizTypeField: Field<DataVizPBlockProps["vizType"]>;

  /** Stores per-block viz config memory across Puck data callbacks. */
  vizConfigMemoryRef: RefObject<DataVizConfigMemory>;
};

type UseDataVizPBlockConfigOptions = {
  dashboardTitle: string;
  workspaceId: Workspace.Id | undefined;
  dashboardId: Dashboard.Id;
  snapshotRevision?: string;
};

function _getDataVizPBlockConfig(
  options: Readonly<DataVizPBlockConfigOptions>,
): AvaPageConfig["components"]["DataViz"] {
  return {
    label: options.label,
    fields: {
      nlQuery: options.nlQueryField,
      vizType: options.vizTypeField,
      vizConfig: options.vizConfigField,
      globalFilterSubscription: options.globalFilterField,
      localFilters: options.localFiltersField,
    } as Fields<DataVizPBlockProps>,
    defaultProps,
    resolveData: async (data, { changed, trigger }) => {
      const originalProps = data.props as DataVizPBlockProps;
      const { props, vizConfigMemory } = makeDataVizPBlockStateFromProps({
        props: originalProps,
        changed,
        trigger,
        blockId: data.props.id,
        vizConfigMemory: options.vizConfigMemoryRef.current,
      });

      options.vizConfigMemoryRef.current = vizConfigMemory;
      return {
        props:
          trigger === "load" ||
          props.columnBindingVersion === 0 ||
          !props.nlQuery.rawSql.trim()
            ? props
            : await options.prepareColumnBindings({
                ...props,
                id: data.props.id,
              }),
      };
    },
    // Puck maps branded strings as objects. Runtime serialized IDs remain
    // strings.
    render:
      /* oxlint-disable-next-line avandar/no-double-assertion --
         Puck types branded ID strings as objects, so TypeScript cannot relate
         DataVizPBlock's props to Puck's render type */
      DataVizPBlock as unknown as AvaPageConfig["components"]["DataViz"]["render"],
  };
}

function useDataVizQueryAuth(
  options: Readonly<UseDataVizPBlockConfigOptions>,
): StructuredQueryAuth {
  return useMemo(() => {
    return options.workspaceId
      ? { auth: "workspace" as const, workspaceId: options.workspaceId }
      : {
          auth: "public" as const,
          publicAvaPageId: options.dashboardId,
          snapshotRevision: options.snapshotRevision ?? "",
        };
  }, [options.workspaceId, options.dashboardId, options.snapshotRevision]);
}

/**
 * Builds the Puck component config for the dashboard's DataViz block: the
 * query, viz type, viz settings, and filter fields, and `DataVizPBlock` as
 * its render. Its `resolveData` keeps `vizType` and `vizConfig` in step and,
 * after an edit, binds a chart that uses column IDs to its query's columns.
 * Use it wherever a dashboard's Puck config is built, for example in the
 * dashboard editor.
 *
 * A hook because the field configs it composes are hooks.
 */
export function useDataVizPBlockConfig(
  options: Readonly<UseDataVizPBlockConfigOptions>,
): AvaPageConfig["components"]["DataViz"] {
  const { t } = useLingui();
  const queryClient = useQueryClient();
  const auth = useDataVizQueryAuth(options);
  const vizConfigMemoryRef = useRef<DataVizConfigMemory>({});
  const nlQueryField = useNLQueryPFieldConfig();
  const vizConfigField = useVizConfigPFieldConfig({
    workspaceId: options.workspaceId,
    dashboardId: options.dashboardId,
    snapshotRevision: options.snapshotRevision,
  });
  const vizTypeField = useVizTypePFieldConfig(auth);
  const globalFilterField = useGlobalFilterSubscriptionPFieldConfig();
  const localFiltersField = useLocalFiltersPFieldConfig(auth);

  return useMemo(() => {
    return _getDataVizPBlockConfig({
      prepareColumnBindings: (props) => {
        return DashboardColumnBindingPreparation.prepareChart({
          props,
          auth,
          queryClient,
          filters: [],
        });
      },
      label: t`Data Visualization`,
      nlQueryField,
      vizConfigField,
      globalFilterField,
      localFiltersField,
      vizTypeField,
      vizConfigMemoryRef,
    });
  }, [
    t,
    auth,
    queryClient,
    nlQueryField,
    vizConfigField,
    vizTypeField,
    globalFilterField,
    localFiltersField,
  ]);
}
