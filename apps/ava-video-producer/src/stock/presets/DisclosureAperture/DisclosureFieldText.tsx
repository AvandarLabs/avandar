import { VIDEO_FONT_REGISTRY } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import { FitText } from "../../primitives/FitText/FitText";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DisclosureFieldShared } from "./DisclosureField/DisclosureFieldShared";
import type { Input } from "./DisclosureAperture.schema";
import type { ReactNode } from "react";

type Props = {
  field: Input["fields"][number];
  index: number;
  input: Input;
  isCopy: boolean;
};

const FIELD_TEXT = {
  x: 34,
  width: 304,
  fontSize: 12,
  maxLines: 2,
  normalizeWhitespace: true,
  breakLongWords: true,
} as const;

function _getLabels(
  field: Props["field"],
  showValues: boolean,
  color: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>["color"],
) {
  return [
    { name: "label", text: field.label, y: 16, color: color.text },
    ...(showValues
      ? [{ name: "value", text: field.value, y: 46, color: color.textMuted }]
      : []),
  ];
}

function useCuratedFieldFit(isCopy: boolean) {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  if (
    VIDEO_FONT_REGISTRY[tokens.text.graphic.data.fontId].source !== "curated"
  ) {
    return undefined;
  }
  const { x: left, y: top, width, height } = DisclosureFieldShared.RECT;
  // A certified crossing keeps the moving row and its labels on the canvas.
  // Check the whole curve, including travel between preflight sample frames.
  const crossing = isCopy
    ? getUncertifiedMotionEasingFromTheme({
        theme,
        kinds: ["travel"],
        neighbors: [],
      })
    : undefined;
  return {
    container: {
      left,
      top,
      width,
      height,
      radius: scales.corner(DisclosureFieldShared.FIELD_CORNER),
      stroke: 0.5,
    },
    unsupportedGeometry:
      crossing?.unsupportedGeometry ??
      (tokens.sketch.box.roughness ? ("rough-box" as const) : undefined),
  };
}

/** Paints the authored name and optional value inside a disclosure row. */
export function DisclosureFieldText({
  field,
  index,
  input,
  isCopy,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const curatedFit = useCuratedFieldFit(isCopy);
  return input.showLabels ? (
    <g>
      {_getLabels(field, input.showValues, tokens.color).map(
        ({ name, ...label }) => {
          const identity = {
            slotId: `${isCopy ? "copies" : "fields"}.${index}.${name}`,
            fieldPath: ["fields", index, name],
          };
          // Classic uses the declared wrapper's authored width and line budget.
          const fitProps = curatedFit
            ? { fit: { ...identity, ...curatedFit } }
            : {
                slotContext: {
                  ...identity,
                  item: "disclosure-aperture",
                  tokenPath: "text.graphic.data",
                },
              };
          return (
            <FitText key={name} {...fitProps} {...label} {...FIELD_TEXT} />
          );
        },
      )}
    </g>
  ) : (
    <SketchedShape
      shape={{ kind: "path", d: "M34 18 h284 M34 42 h236" }}
      profile={tokens.sketch.shape}
      stroke={tokens.color.inactive}
      strokeWidth={scales.stroke(tokens.stroke.default)}
    />
  );
}
