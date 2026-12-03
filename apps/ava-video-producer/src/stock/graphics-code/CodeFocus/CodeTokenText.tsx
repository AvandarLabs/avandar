import { getTextPresentationFromRun } from "../../../textMetrics/theme/getTextPresentationFromRun";
import { getStockTextLayoutFromSlot } from "../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CodeSpans } from "./CodeSpans";
import type { TextPresentation } from "../../../textMetrics/theme/getTextPresentationFromRun";
import type { getCodeFocusLineLayout } from "../../presets/CodeFocus/getCodeFocusTextSlots";
import type { ReactNode } from "react";

type Props = {
  line: ReturnType<typeof getCodeFocusLineLayout>;
  accent: string;
};

function _getPresentation(line: Props["line"]): TextPresentation {
  const measured = getStockTextLayoutFromSlot(line.slot);
  if (!measured.ok) {
    throw new Error(
      measured.issues
        .map((issue) => {
          return `${issue.item}/${issue.slotId}: ${issue.reason}`;
        })
        .join("\n"),
    );
  }
  if (measured.value.profile !== "generic") {
    throw new Error("CodeTokenText requires a generic measured line");
  }
  return getTextPresentationFromRun({
    style: measured.value.style,
    run: measured.value.layout.lines[0]?.run,
  });
}

/** Paints colored tokens from one run, retaining authored source ids. */
export function CodeTokenText({ line, accent }: Readonly<Props>): ReactNode {
  const filter = GraphicThemeHooks.useGraphicFilter("text.graphic.code");
  const presentation = _getPresentation(line);
  const role = line.slot.role;
  return (
    <text
      style={presentation.attributes}
      aria-label={line.slot.text}
      data-text-slot={line.slot.slotId}
      textAnchor="start"
      filter={filter}
      fillOpacity={role.alpha < 1 ? role.alpha : undefined}
      strokeWidth={role.strokeWidth}
      paintOrder={role.strokeWidth ? "stroke" : undefined}
      xmlSpace="preserve"
    >
      <CodeSpans line={line} accent={accent} presentation={presentation} />
    </text>
  );
}
