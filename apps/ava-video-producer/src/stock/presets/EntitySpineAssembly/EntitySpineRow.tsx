import { propEq } from "@avandar/utils";
import { Motion } from "../../../motion";
import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { LiteralDataText } from "../../primitives/LiteralDataText/LiteralDataText";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { EntitySpineRowLabels } from "./EntitySpineRowLabels/EntitySpineRowLabels";
import { useSpineRowSlots } from "./useSpineRowSlots";
import type { Input } from "./EntitySpineAssembly.schema";
import type { ReactNode } from "react";

type SpineRowAttachment = {
  value: number | null;
  y: number;
  attachment: number;
  x: number;
};

type Props = {
  input: Input;
  entity: Input["entities"][number];
  index: number;
  frame: number;
  accent: string;
};
/** Frames the spine rows take to slide into their column. */
const ALIGN_FRAMES = 35;
/** A spine row's corner before the corner style scales it. */
const ROW_CORNER = 6;

type GetSpineRowAttachmentOptions = {
  input: Input;
  entity: Input["entities"][number];
  index: number;
  frame: number;
  motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;
};
/** Samples the authored spine row attachment. */
function _getSpineRowAttachment({
  input,
  entity,
  index,
  frame,
  motion,
}: Readonly<GetSpineRowAttachmentOptions>): SpineRowAttachment {
  const rows = input.observations.filter(propEq("entityId", entity.id));
  const value = rows.length
    ? rows.reduce((sum, row) => {
        return sum + row.value;
      }, 0)
    : null;
  const y = 120 + index * 100,
    // A missing value attaches as the summed values land, at 139.
    attachment = Motion.ramp({
      frame,
      at: 106,
      dur: 139 - 106,
      easing: motion.travel.easing,
    });
  const x = Motion.mix({
    t: Motion.ramp({
      frame,
      at: 13,
      dur: motion.scale(ALIGN_FRAMES),
      easing: motion.travel.easing,
    }),
    from: 495 + index * 12,
    to: 460,
  });
  return { value, y, attachment, x };
}

/** One spine row receives a nullable aggregate without changing membership. */
export function EntitySpineRow(props: Readonly<Props>): ReactNode {
  const { input, entity, index, frame, accent } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const state = _getSpineRowAttachment({ ...props, motion });
  const { labelSlot, idSlot } = useSpineRowSlots(index, state);
  return (
    <g
      data-entity-row={entity.id}
      data-value={state.attachment === 1 ? String(state.value) : "pending"}
    >
      <StockRect
        data-spine-body={entity.id}
        x={state.x}
        y={state.y}
        width={440}
        height={84}
        rx={scales.corner(ROW_CORNER)}
        fill={tokens.color.surface}
        stroke={accent}
      />
      <LabelSlots
        slotContexts={[labelSlot]}
        labels={[[entity.label, state.x + 15, state.y + 18, 200, 14, 3]]}
      />
      <LiteralDataText
        slotContext={idSlot}
        value={entity.id}
        x={state.x + 15}
        y={state.y + 75}
      />
      <EntitySpineRowLabels
        entityIndex={index}
        value={state.value}
        attachment={state.attachment}
        frame={frame}
        input={input}
        y={state.y}
      />
    </g>
  );
}
