import { useQuery } from "@avandar/query-hooks";
import { Trans, useLingui } from "@lingui/react/macro";
import { Group, Loader, Stack, Text, Title } from "@mantine/core";
import { IconMap } from "@tabler/icons-react";
import { useMemo } from "react";
import { prepareMapSnapshots } from "@/clients/dashboards/DashboardClient/dashboardSnapshotHelpers/dashboardMapSnapshots";
import { INCOMPLETE_LOCATION_SOURCES_MESSAGE } from "@/clients/dashboards/DashboardClient/incompleteLocationSourcesMessage";
import { DashboardMapBlocks } from "@/clients/dashboards/DashboardMapBlocks/DashboardMapBlocks";
import { IncompleteLocationSourcesError } from "@/clients/qetl/QueryMediator/datasetLocations/assertCompleteLocationSources/assertCompleteLocationSources";
import { PublishMapLayersList } from "@/views/DashboardApp/DashboardShareModal/PublishMapLayersPreview/PublishMapLayersList";
import type { Dashboard } from "$/models/Dashboard/Dashboard";
import type { I18n } from "@lingui/core";
import type { ReactNode } from "react";

type Props = { dashboard: Dashboard.T };

type PublishMapPreview = {
  hasMaps: boolean;
  snapshots: Awaited<ReturnType<typeof prepareMapSnapshots>>;
  isLoading: boolean;
  error: Error | undefined;
};

function usePublishMapPreview(dashboard: Dashboard.T): PublishMapPreview {
  const mapIds = useMemo(() => {
    return DashboardMapBlocks.getMapIds(dashboard.config);
  }, [dashboard.config]);
  const [snapshots, isLoading, query] = useQuery({
    queryKey: ["publish-map-preview", dashboard],
    queryFn: async () => {
      return await prepareMapSnapshots({ dashboard, visibility: "public" });
    },
    enabled: mapIds.length > 0,
    // Each opening recompiles, so the preview matches what publishing
    // compiles even when a map's layers or data changed since last time.
    refetchOnMount: "always",
    gcTime: 0,
  });
  return {
    hasMaps: mapIds.length > 0,
    snapshots: snapshots ?? [],
    isLoading,
    error: query.error ?? undefined,
  };
}

function _getPreviewErrorContent({
  error,
  i18n,
}: Readonly<{ error: Error; i18n: I18n }>): ReactNode {
  return error instanceof IncompleteLocationSourcesError ? (
    i18n._(INCOMPLETE_LOCATION_SOURCES_MESSAGE)
  ) : (
    <Trans>
      A map could not be prepared for publishing. Open it in Maps to check its
      layers.
    </Trans>
  );
}

/**
 * Shows, before a public publish, exactly what each map will put on the web:
 * it compiles the maps the way publishing will and lists every layer with its
 * feature count.
 */
export function PublishMapLayersPreview({
  dashboard,
}: Readonly<Props>): ReactNode {
  const { i18n, t } = useLingui();
  const preview = usePublishMapPreview(dashboard);
  if (!preview.hasMaps) {
    return null;
  }
  return (
    <Stack gap="xs">
      <Group gap={6} align="center">
        <IconMap size={16} aria-hidden />
        <Title order={5} fw={600}>
          <Trans>Maps</Trans>
        </Title>
      </Group>
      <Text size="xs" c="dimmed">
        <Trans>
          Maps are published as what they show: each layer's shapes and popup
          columns, with displaced and aggregated layers already protected. The
          data behind them is not published.
        </Trans>
      </Text>
      {preview.isLoading ? (
        <Loader size="xs" aria-label={t`Checking what each map publishes`} />
      ) : null}
      {preview.error ? (
        <Text size="xs" c="danger" role="alert">
          {_getPreviewErrorContent({ error: preview.error, i18n })}
        </Text>
      ) : null}
      {preview.snapshots.map((snapshot) => {
        return (
          <PublishMapLayersList key={snapshot.mapId} snapshot={snapshot} />
        );
      })}
    </Stack>
  );
}
