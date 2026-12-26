import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { PAGE } from "../reviewLayout.constants";
import { SetupFadeIn } from "../SetupFadeIn";
import { useLiteralWidth } from "../useLiteralWidth";
import { useNumberSizes } from "../useNumberSize";
import { DistanceGuides } from "./DistanceGuides";
import { FigureOnPage } from "./FigureOnPage";
import { getPagePlaces } from "./getPagePlaces";
import { NamePlaces } from "./NamePlaces";
import type { Input } from "../PdfNearestLabelReview.schema";
import type { ReactNode } from "react";

/** The page: a figure, the places of two names and how far apart they are. */
export function ReviewPage({
  input,
  frame,
}: Readonly<{ input: Input; frame: number }>): ReactNode {
  const { color, corner } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = useCappedStroke("hairline");
  const widthShare = useLiteralWidth(input.figure.text);
  const sizes = useNumberSizes();
  const places = getPagePlaces({ input, widthShare, sizes });
  return (
    <>
      <SteadyRect
        data-source-page="true"
        {...PAGE}
        rx={scales.corner(corner.chip)}
        fill={color.surface}
        stroke={color.line}
        strokeWidth={strokeWidth}
      />
      <DistanceGuides {...{ input, frame }} />
      <SetupFadeIn frame={frame}>
        <NamePlaces labels={input.labels} keys={places.keys} />
        <FigureOnPage figure={input.figure} place={places.figure} />
      </SetupFadeIn>
    </>
  );
}
