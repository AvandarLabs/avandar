import { useMemo } from "react";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { AnchorLabels } from "./AnchorLabels";
import { getUncertaintyMomentFromMotion } from "./getUncertaintyMomentFromMotion";
import { IntervalBandAndEndpoints } from "./IntervalBandAndEndpoints";
import { getUncertaintyLayout } from "./layout/getUncertaintyLayout";
import { MARKER_RADIUS } from "./layout/uncertaintyLayout.constants";
import { UncertaintyMeaning } from "./UncertaintyMeaning";
import { UncertaintyReference } from "./UncertaintyReference";
import { UncertaintyRuler } from "./UncertaintyRuler";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./UncertaintyUnfold.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

/**
 * Supplied bounds unfold around an estimate that never moves, on one ruler
 * that also places the optional reference and every value.
 */
export function UncertaintyUnfold({
  frame,
  input,
  accent,
  id,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const layout = useMemo(() => {
    return getUncertaintyLayout({ input, role });
  }, [input, role]);
  const moment = getUncertaintyMomentFromMotion({ motion, frame });
  return (
    <g opacity={motion.reveal(frame, 12)}>
      <UncertaintyRuler layout={layout} />
      <IntervalBandAndEndpoints
        layout={layout}
        unfold={moment.unfold}
        accent={accent}
        patternId={`interval-${encodeURIComponent(id)}`}
      />
      <AnchorLabels
        anchors={layout.anchors}
        boundOpacity={moment.settledOpacity}
      />
      <UncertaintyReference
        layout={layout}
        progress={moment.bladeProgress}
        opacity={moment.settledOpacity}
      />
      {/* On top of the blade, which may stand on the estimate itself. */}
      <circle
        data-estimate-point="true"
        cx={layout.pointX}
        cy={layout.rulerY}
        r={MARKER_RADIUS}
        fill={accent}
      />
      <UncertaintyMeaning layout={layout} moment={moment} accent={accent} />
    </g>
  );
}
