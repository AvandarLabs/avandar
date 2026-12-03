import { useLingui } from "@lingui/react/macro";
import { Badge, Group, Loader } from "@mantine/core";
import { IconCircleX } from "@tabler/icons-react";
import { match } from "ts-pattern";
import { ReadyOperationalStatus } from "@/views/GisApp/panels/LayerPanel/LayerRow/LayerStatusBadge/ReadyOperationalStatus";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { getMapLayerOperationalState } from "@/views/GisApp/layers/getMapLayerOperationalState/getMapLayerOperationalState";
import type { MapLayerViewState } from "@/views/GisApp/layers/MapLayerViewState.types";
import type { ReactNode } from "react";

type OperationalState = ReturnType<typeof getMapLayerOperationalState>;

type Props = {
  viewState: MapLayerViewState;
  operationalState: OperationalState;
  geoBinding: MapLayer.GeoBinding | undefined;
};

function _renderLoadErrorBadge(label: string): ReactNode {
  return (
    <Badge
      color="danger"
      variant="light"
      size="xs"
      leftSection={<IconCircleX size={9} stroke={2.4} />}
    >
      {label}
    </Badge>
  );
}

/** Reports load, empty, error, and ready counts for a layer row. */
export function LayerLoadStatus(props: Readonly<Props>): ReactNode {
  const { viewState, operationalState, geoBinding } = props;
  const { t } = useLingui();
  return match(viewState.status)
    .with("unbound", () => {
      return <>{t`Needs geometry`}</>;
    })
    .with("loading", () => {
      return (
        <Group gap={4} wrap="nowrap">
          <Loader size={11} />
          {t`Loading`}
        </Group>
      );
    })
    .with("error", () => {
      return _renderLoadErrorBadge(t`Could not load`);
    })
    .with("empty", () => {
      return (
        <Badge color="neutral" variant="light" size="xs">
          {t`No rows`}
        </Badge>
      );
    })
    .with("ready", () => {
      return (
        <ReadyOperationalStatus
          droppedRowCount={viewState.droppedRowCount}
          featureCount={viewState.featureCount}
          operationalState={operationalState}
          geoBinding={geoBinding}
        />
      );
    })
    .exhaustive();
}
