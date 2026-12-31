import { prop } from "@avandar/utils";
import { VIDEO_FONT_REGISTRY } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import { PaintedFitText } from "../../primitives/FitText/PaintedFitText/PaintedFitText";
import { getSlotWithRoomForSpacing } from "../../primitives/LabelInRoom/getSlotWithRoomForSpacing";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { getTextFitInsideOwnBounds } from "../../textFit/getTextFitInsideOwnBounds";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { RoomyType } from "../../primitives/RoomyLabel/roomyLabelHelpers";
import type { ReactNode } from "react";

type LegendState = { text: string; fieldPath: readonly string[] };
type Props = {
  states: readonly [LegendState, LegendState];
  isNormalized: boolean;
  slotId: string;
  x: number;
  y: number;
  width: number;
  step: "3xs" | "xs";
  /** Where the room of its one line ends. */
  bottom: number;
};

function _getLegendSlot({
  props,
  role,
  type,
}: Readonly<{
  props: Readonly<Props>;
  type: RoomyType;
  role: ReturnType<
    typeof GraphicThemeHooks.useGraphicTokens
  >["text"]["graphic"]["data"];
}>) {
  const { states, isNormalized, slotId, x, y, width } = props;
  const active = states[isNormalized ? 1 : 0];
  const alternate = states[isNormalized ? 0 : 1];
  const slot = getWrappedSlotFromHint({
    item: "population-normalized-map",
    tokenPath: "text.graphic.data",
    role,
    text: active.text,
    fontSize: type.fontSize,
    ...{ x, y: y + type.drop, width },
    maxLines: 1,
    normalizeWhitespace: true,
    breakLongWords: true,
    hint: { slotId, fieldPath: active.fieldPath },
  });
  // Attribute a failing hidden state to its own editable field.
  const alternateFails =
    /* oxlint-disable-next-line video-theme/no-preset-profile-branches --
       When a value fails, Classic names the field on screen, never the hidden
       one. */
    VIDEO_FONT_REGISTRY[role.fontId].source === "curated" &&
    !getTextFitInsideOwnBounds({ ...slot, ...alternate }).ok;
  return {
    ...slot,
    fieldPath: alternateFails ? alternate.fieldPath : active.fieldPath,
    envelopeTexts: states.map(prop("text")),
  };
}

/** Checks both legend states while painting the current wrapped label. */
export function PopulationLegendValue(props: Readonly<Props>): ReactNode {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const collector = useTextFitCollector();
  const { states, step, width, y, bottom } = props;
  const type = useRoomyType({
    step,
    rooms: states.map(({ text }) => {
      return { text, width, maxLines: 1, y, bottom };
    }),
  });
  const authored = _getLegendSlot({ props, role, type });
  const slot = getTextFitInsideOwnBounds(authored).ok
    ? getSlotWithRoomForSpacing({ slot: authored, bottom })
    : authored;
  const fitted = measureSlotForPaint({ collector, slot });
  return <PaintedFitText fitted={fitted} />;
}
