import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useAliquotStrokes } from "../useAliquotStrokes";
import { ActiveTubeOutline } from "./ActiveTubeOutline";
import { AliquotTubeLabels } from "./AliquotTubeLabels";
import { AliquotTubeOutline } from "./AliquotTubeOutline";
import { TUBE_SCALE } from "./getTubeShape";
import type { AnimatedVolume } from "../getAliquotAnimation";
import type { Input } from "../SpecimenAliquotBalance.schema";
import type { AliquotLayout } from "../useAliquotLayout";
import type { ReactNode } from "react";

type Props = {
  tube: Input["parent"];
  parentId: string;
  x: number;
  volume: AnimatedVolume;
  fieldPath: ReadonlyArray<string | number>;
  layout: AliquotLayout;
  showIdentity: boolean;
  accent: string;
  /** Whether its share of the specimen has started to arrive. */
  isFilled: boolean;
  /** How strongly it is marked as one of the pair that exchanges volume. */
  activeOpacity: number;
};

/**
 * Equal-width tubes encode the same material scale, including empty parents.
 */
export function AliquotTube(props: Readonly<Props>): ReactNode {
  const { tube, x, volume, activeOpacity } = props;
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const strokes = useAliquotStrokes();
  const height = volume.value * TUBE_SCALE.unitHeight;
  return (
    <g>
      <AliquotTubeOutline id={tube.id} x={x} />
      <rect
        data-liquid-id={tube.id}
        data-parent-id={props.parentId}
        x={x - 20}
        y={TUBE_SCALE.base - height}
        width={40}
        height={height}
        fill={props.accent}
        opacity={atomic.opacity["70"]}
      />
      {activeOpacity > 0 ? (
        <ActiveTubeOutline id={tube.id} x={x} opacity={activeOpacity} />
      ) : undefined}
      <SteadyShape
        shape={{ kind: "path", d: `M${x - 29} 146 H${x + 29}` }}
        profile={tokens.sketch.shape}
        stroke={props.isFilled ? tokens.color.accentAlt : tokens.color.inactive}
        strokeWidth={strokes.cap}
      />
      <AliquotTubeLabels
        {...{ tube, x, volume }}
        layout={props.layout}
        fieldPath={props.fieldPath}
        showIdentity={props.showIdentity}
      />
    </g>
  );
}
