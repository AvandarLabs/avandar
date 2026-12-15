import { useQueryClient } from "@tanstack/react-query";
import { useLayoutEffect, useMemo } from "react";
import { DashboardFilterStateManager } from "@/views/DashboardApp/DashboardFilterStateManager/DashboardFilterStateManager";
import { DataVizRuntimeTargets } from "../DataVizRuntimeTargets";
import { makeRuntimeColumnBindingsFromDataVizProps } from "../makeSavedColumnBindingsFromDataVizProps/makeRuntimeColumnBindingsFromDataVizProps";
import { useDataVizColumnBindings } from "../useDataVizColumnBindings/useDataVizColumnBindings";
import type { Props } from "../DataVizPBlock/DataVizPBlock";
import type { DataVizRuntimeColumnBindings } from "../makeSavedColumnBindingsFromDataVizProps/makeRuntimeColumnBindingsFromDataVizProps";
import type { StructuredQueryAuth } from "@/clients/queries/runStructuredQuery/runStructuredQuery.types";

type RuntimeColumnBindingsState = ReturnType<
  typeof useDataVizColumnBindings
> & {
  runtime: DataVizRuntimeColumnBindings | undefined;
};

type UseDataVizRuntimeColumnBindingsOptions = Readonly<{
  props: Readonly<Props & { id: string }>;
  auth: StructuredQueryAuth;
}>;

type UseRememberRuntimeTargetsOptions = {
  id: string;
  auth: StructuredQueryAuth;
  rawSql: string;
  runtime: DataVizRuntimeColumnBindings | undefined;
};

function useRememberRuntimeTargets({
  id,
  auth,
  rawSql,
  runtime,
}: UseRememberRuntimeTargetsOptions): void {
  const queryClient = useQueryClient();
  useLayoutEffect(
    function rememberRuntimeTargets() {
      if (runtime) {
        DataVizRuntimeTargets.set({
          queryClient,
          scope: { id, auth, rawSql },
          targets: runtime.global.targets,
        });
      }
    },
    [queryClient, id, auth, rawSql, runtime],
  );
}

/**
 * Discovers a chart query's unfiltered `QueryResult` columns, then binds the
 * chart's settings and filters to their column IDs in memory, saving nothing
 * to the dashboard. Use it wherever a chart needs its bindings while it is on
 * screen, for example to render it or to edit its settings.
 */
export function useDataVizRuntimeColumnBindings(
  options: UseDataVizRuntimeColumnBindingsOptions,
): RuntimeColumnBindingsState {
  const { props, auth } = options;
  const queryClient = useQueryClient();
  const { filtersById } = DashboardFilterStateManager.useState();
  const discovery = useDataVizColumnBindings({
    scopeKey: props.id,
    rawSql: props.nlQuery.rawSql,
    initialRegistry:
      props.columnBindingVersion === 1
        ? { ...props.columnBindings, scopeKey: props.id }
        : undefined,
    auth,
    projections: [],
  });
  const runtime = useMemo(() => {
    if (!discovery.schema) {
      return undefined;
    }
    return makeRuntimeColumnBindingsFromDataVizProps({
      props,
      schema: discovery.schema,
      filters: Object.values(filtersById),
      cachedTargets: DataVizRuntimeTargets.get({
        queryClient,
        scope: { id: props.id, auth, rawSql: props.nlQuery.rawSql },
      }),
    });
  }, [discovery.schema, props, filtersById, queryClient, auth]);
  useRememberRuntimeTargets({
    id: props.id,
    auth,
    rawSql: props.nlQuery.rawSql,
    runtime,
  });
  return { ...discovery, runtime };
}
