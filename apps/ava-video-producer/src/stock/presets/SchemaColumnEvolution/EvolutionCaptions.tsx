import { prop } from "@avandar/utils";
import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { STOCK_TEXT_CANVAS } from "../../primitives/stockTextSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { EVOLUTION_TABLE } from "./EvolutionTableGeometry.constants";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { Input } from "./SchemaColumnEvolution.schema";
import type { ComponentProps, ReactNode } from "react";

type Props = { input: Input; frame: number };
type LabelSlotsProps = ComponentProps<typeof LabelSlots>;
type Caption = {
  label: LabelSlotsProps["labels"][number];
  fit: TextFitHint;
};

function _createCaption({
  label,
  fieldPath,
  top,
  bottom,
}: Readonly<{
  label: Caption["label"];
  fieldPath: readonly string[];
  top: number;
  bottom: number;
}>): Caption {
  return {
    label,
    fit: {
      slotId: fieldPath.join("."),
      fieldPath,
      bounds: {
        x: 0,
        y: top,
        width: STOCK_TEXT_CANVAS.width,
        height: bottom - top,
      },
    },
  };
}

function _createTopCaptions(phaseLabels: Readonly<Input["phaseLabels"]>) {
  const specs = [
    ["before", 80, 375],
    ["expanded", 500, 380],
  ] as const;
  const headerEdge = EVOLUTION_TABLE.headerTop - EVOLUTION_TABLE.boxHalfStroke;
  return specs.map(([phase, x, width]) => {
    return _createCaption({
      label: [phaseLabels[phase], x, 65, width, 16, 3],
      fieldPath: ["phaseLabels", phase],
      top: 0,
      bottom: headerEdge,
    });
  });
}

function _createBottomCaptions(input: Readonly<Input>) {
  const {
    firstRowTop,
    rowPitch,
    rowHeight,
    boxHalfStroke,
    laterRowEntryOffset,
  } = EVOLUTION_TABLE;
  const settledRowBottom =
    firstRowTop +
    input.earlierRecords.length * rowPitch +
    rowHeight +
    boxHalfStroke;
  const later = _createCaption({
    label: [input.phaseLabels.later, 80, 520, 800, 16, 1],
    fieldPath: ["phaseLabels", "later"],
    top: settledRowBottom,
    bottom: STOCK_TEXT_CANVAS.height,
  });
  const evidence = _createCaption({
    label: [input.evidenceLabel, 80, 550, 800, 12, 3],
    fieldPath: ["evidenceLabel"],
    top: settledRowBottom + laterRowEntryOffset,
    bottom: STOCK_TEXT_CANVAS.height,
  });
  return { later, evidence };
}

function _createCaptionProps({
  captions,
  hasRoughBox,
}: Readonly<{
  captions: readonly Caption[];
  hasRoughBox: boolean;
}>): LabelSlotsProps {
  const unsupportedGeometry = hasRoughBox ? "rough-box" : undefined;
  return {
    labels: captions.map(prop("label")),
    fits: captions.map(({ fit }) => {
      return { ...fit, unsupportedGeometry };
    }),
  };
}

/** Optional version captions leave the evidence boundary visible. */
export function EvolutionCaptions({
  input,
  frame,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const hasRoughBox = sketch.box.roughness > 0;
  const { later, evidence } = _createBottomCaptions(input);
  return (
    <g>
      {input.showVersionLabels ? (
        <LabelSlots
          {..._createCaptionProps({
            captions: _createTopCaptions(input.phaseLabels),
            hasRoughBox,
          })}
        />
      ) : null}
      {input.showVersionLabels && frame >= 132 ? (
        <g opacity={motion.reveal(frame, 132)}>
          <LabelSlots
            {..._createCaptionProps({ captions: [later], hasRoughBox })}
          />
        </g>
      ) : null}
      <LabelSlots
        {..._createCaptionProps({ captions: [evidence], hasRoughBox })}
      />
    </g>
  );
}
