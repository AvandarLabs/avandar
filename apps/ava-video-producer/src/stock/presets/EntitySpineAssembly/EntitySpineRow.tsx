import { propEq } from "@avandar/utils";
import { Motion } from "../../../motion";
import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { EntitySpineRowLabels } from "./EntitySpineRowLabels/EntitySpineRowLabels";
import { SpineLiteral } from "./SpineLiteral";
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
const SETTLED_ROW_X = 460;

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
    to: SETTLED_ROW_X,
  });
  return { value, y, attachment, x };
}

function _getSpineRowCard(left: number, top: number, radius: number) {
  return {
    left,
    top,
    width: 440,
    height: 84,
    radius,
    stroke: 0.5,
  };
}

function _getSpineRowLabelFit({
  index,
  card,
}: Readonly<{ index: number; card: ReturnType<typeof _getSpineRowCard> }>) {
  return [
    {
      slotId: `entities.${index}.label`,
      fieldPath: ["entities", index, "label"],
      container: card,
    },
  ];
}

function _getSpineEntityId({
  value,
  index,
  card,
}: Readonly<{
  value: string;
  index: number;
  card: ReturnType<typeof _getSpineRowCard>;
}>) {
  return {
    value,
    slotId: `entities.${index}.id`,
    fieldPath: ["entities", index, "id"],
    container: card,
    x: card.left + 15,
    y: card.top + 75,
  };
}

/** One spine row receives a nullable aggregate without changing membership. */
export function EntitySpineRow(props: Readonly<Props>): ReactNode {
  const { input, entity, index, frame, accent } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { value, y, attachment, x } = _getSpineRowAttachment({
    input,
    entity,
    index,
    frame,
    motion,
  });
  const card = _getSpineRowCard(x, y, scales.corner(ROW_CORNER));
  return (
    <g
      data-entity-row={entity.id}
      data-value={attachment === 1 ? String(value) : "pending"}
    >
      <StockRect
        data-spine-body={entity.id}
        x={x}
        y={y}
        width={440}
        height={84}
        rx={scales.corner(ROW_CORNER)}
        fill={tokens.color.surface}
        stroke={accent}
      />
      <LabelSlots
        fits={_getSpineRowLabelFit({ index, card })}
        labels={[[entity.label, x + 15, y + 18, 200, 14, 3]]}
      />
      <SpineLiteral {..._getSpineEntityId({ value: entity.id, index, card })} />
      {/* The fixed result checks the settled card as the backdrop arrives. */}
      <EntitySpineRowLabels
        {...{ value, attachment, frame, input, y, index }}
        card={value === null ? card : { ...card, left: SETTLED_ROW_X }}
      />
    </g>
  );
}
