import assert from "node:assert/strict";
import test from "node:test";
import { renderUnderCollector } from "../../../textFit/__tests__/textFitTestHelpers";
import { measureSlotForPaint } from "../../../textFit/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../../textFit/textFitSlotHelpers";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { FitText } from "../FitText";
import { PaintedFitText } from "./PaintedFitText";
import type { ComponentProps, ReactNode } from "react";

type MeasuredLabelProps = Omit<
  ComponentProps<typeof PaintedFitText>,
  "fitted"
> & { x: number; y: number };

const THEME_IDS = ["classic", "figtree-studio"] as const;
const HINT = { slotId: "label", fieldPath: ["label"] };
const LABEL = {
  text: "Visits by household and week",
  width: 120,
  fontSize: 16,
  maxLines: 3,
  anchor: "middle",
} as const;

/** Measures the label at x and y, then paints it the way a preset does. */
function MeasuredLabel({
  x,
  y,
  ...painted
}: Readonly<MeasuredLabelProps>): ReactNode {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const slot = getWrappedSlotFromHint({
    ...LABEL,
    x,
    y,
    role,
    item: "sample",
    tokenPath: "text.graphic.data",
    normalizeWhitespace: false,
    breakLongWords: false,
    hint: HINT,
  });
  const fitted = measureSlotForPaint({ collector: undefined, slot });
  return <PaintedFitText fitted={fitted} {...painted} />;
}

THEME_IDS.forEach((themeId) => {
  const draw = (children: ReactNode): string => {
    return renderUnderCollector({ themeId, children });
  };

  test(`a measured label paints what FitText paints under ${themeId}`, () => {
    assert.equal(
      draw(<MeasuredLabel x={300} y={60} />),
      draw(<FitText {...LABEL} x={300} y={60} fit={HINT} />),
    );
  });

  test(`a local position replaces the measured one under ${themeId}`, () => {
    assert.equal(
      draw(<MeasuredLabel x={300} y={60} position={{ x: 80 }} />),
      draw(<FitText {...LABEL} x={80} y={60} fit={HINT} />),
    );
    assert.equal(
      draw(<MeasuredLabel x={300} y={60} position={{ x: 80, y: 90 }} />),
      draw(<FitText {...LABEL} x={80} y={90} fit={HINT} />),
    );
  });

  test(`an undefined axis keeps the measured one under ${themeId}`, () => {
    assert.equal(
      draw(<MeasuredLabel x={300} y={60} position={{ x: undefined }} />),
      draw(<FitText {...LABEL} x={300} y={60} fit={HINT} />),
    );
    assert.equal(
      draw(<MeasuredLabel x={300} y={60} position={{ y: undefined }} />),
      draw(<FitText {...LABEL} x={300} y={60} fit={HINT} />),
    );
  });

  test(`a given colour replaces the role's under ${themeId}`, () => {
    assert.equal(
      draw(<MeasuredLabel x={300} y={60} color="#00ff00" />),
      draw(<FitText {...LABEL} x={300} y={60} color="#00ff00" fit={HINT} />),
    );
  });

  test(`a label that failed to measure paints nothing under ${themeId}`, () => {
    assert.equal(draw(<PaintedFitText fitted={undefined} />), draw(null));
  });
});
