import { useLingui } from "@lingui/react/macro";
import { CanvasDrawer } from "@/components/CanvasDrawer/CanvasDrawer";
import { FeatureInspectorHeader } from "@/views/GisApp/panels/FeatureInspector/FeatureInspectorHeader/FeatureInspectorHeader";
import type { ReactNode } from "react";
import { InspectorContent } from "@/views/GisApp/panels/FeatureInspector/InspectorContent";
import type { Props } from "@/views/GisApp/panels/FeatureInspector/FeatureInspector.types";

const FEATURE_DRAWER_REGION_ID = "gis-feature-drawer-region";
const FEATURE_DRAWER_TITLE_ID = "gis-feature-drawer-title";

/** The drawer's heading for whatever it currently shows. */
function useInspectorTitle(props: Readonly<Props>): string {
  const { feature, cluster, pointResults } = props;
  const { t } = useLingui();
  if (feature === undefined && cluster !== undefined) {
    return t`Features in cluster (${cluster.pointCount})`;
  }
  if (feature === undefined && pointResults !== undefined) {
    const total = pointResults.groups.reduce((sum, group) => {
      return sum + group.features.length;
    }, 0);
    return t`Points here (${total})`;
  }
  return t`Feature`;
}

/**
 * Shows the drawer under the map for what a click found: a cluster's member
 * features, the points sharing a spot, or one feature's fields. A feature
 * reached from either table can return to it, and one opened over a feature
 * list can return to the list.
 */
export function FeatureInspector(props: Readonly<Props>): ReactNode {
  const title = useInspectorTitle(props);
  return (
    <CanvasDrawer opened={props.opened} canvasRef={props.canvasRef}>
      <CanvasDrawer.ResizeHandle />
      <CanvasDrawer.Body regionId={FEATURE_DRAWER_REGION_ID}>
        <div role="region" aria-labelledby={FEATURE_DRAWER_TITLE_ID}>
          <FeatureInspectorHeader
            onClose={props.onClose}
            titleId={FEATURE_DRAWER_TITLE_ID}
            title={title}
          />
          <InspectorContent {...props} />
        </div>
      </CanvasDrawer.Body>
    </CanvasDrawer>
  );
}
