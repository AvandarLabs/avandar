import { Plural } from "@lingui/react/macro";
import { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type { ReactNode } from "react";

type Props = {
  featureCount: number;
  /** The layer's binding, which decides whether it draws points or areas. */
  geoBinding: MapLayer.GeoBinding | undefined;
};

/** A ready layer's feature count, named as points, areas, or features. */
export function ReadyFeatureCount({
  featureCount,
  geoBinding,
}: Readonly<Props>): ReactNode {
  if (MapLayer.isAreaGeoBinding(geoBinding)) {
    return <Plural value={featureCount} one="# area" other="# areas" />;
  }
  if (geoBinding === undefined || MapLayer.isPointGeoBinding(geoBinding)) {
    return <Plural value={featureCount} one="# point" other="# points" />;
  }
  return <Plural value={featureCount} one="# feature" other="# features" />;
}
