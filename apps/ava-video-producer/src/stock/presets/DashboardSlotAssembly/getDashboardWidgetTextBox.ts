import { getTextFitInsideOwnBounds } from "../../textFit/getTextFitInsideOwnBounds";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { getDashboardWidgetLineLabels } from "./getDashboardWidgetLineLabels";
import type { FitText } from "../../primitives/FitText/FitText";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

type Options = {
  full: TextFitContainer;
  minimumHeight: number;
  title: Parameters<typeof FitText>[0];
  content: Parameters<typeof getDashboardWidgetLineLabels>[0];
  data: ReturnType<
    typeof GraphicThemeHooks.useGraphicTokens
  >["text"]["graphic"]["data"];
};

/**
 * Gives DashboardWidgetPanel one text box for every pose, allowing a dense
 * label to claim additional height up to the full reservation.
 */
export function getDashboardWidgetTextBox({
  full,
  minimumHeight,
  title,
  content,
  data,
}: Readonly<Options>): TextFitContainer {
  const labels = [title, ...getDashboardWidgetLineLabels(content)];
  const candidates = [minimumHeight, (minimumHeight + full.height) / 2];
  const height = candidates.find((candidate) => {
    const container = { ...full, height: candidate };
    return labels.every((label) => {
      const slot = getWrappedSlotFromHint({
        ...label,
        item: "dashboard-slot-assembly",
        role: data,
        tokenPath: "text.graphic.data",
        breakLongWords: true,
        normalizeWhitespace: true,
        hint: { container },
      });
      return getTextFitInsideOwnBounds(slot).ok;
    });
  });
  return { ...full, height: height ?? full.height };
}
