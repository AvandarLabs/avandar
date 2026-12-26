import { useLingui } from "@lingui/react/macro";
import { Badge } from "@mantine/core";
import { IconAlertTriangle } from "@tabler/icons-react";
import { ReadyFeatureCount } from "@/views/GisApp/panels/LayerPanel/LayerRow/LayerStatusBadge/ReadyFeatureCount";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { ReactNode } from "react";

type Props = {
  droppedRowCount: number;
  featureCount: number;
  /** The layer's binding, which decides whether it draws points or areas. */
  geoBinding: MapLayer.GeoBinding | undefined;
};

/** Reports mapped and unmapped counts for a ready layer. */
export function ReadyLayerStatus({
  droppedRowCount,
  featureCount,
  geoBinding,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  if (droppedRowCount > 0) {
    return (
      <Badge
        color="warning"
        variant="light"
        size="xs"
        leftSection={<IconAlertTriangle size={9} stroke={2.4} />}
      >
        {t`${droppedRowCount} rows unmapped`}
      </Badge>
    );
  }
  return (
    <ReadyFeatureCount featureCount={featureCount} geoBinding={geoBinding} />
  );
}
