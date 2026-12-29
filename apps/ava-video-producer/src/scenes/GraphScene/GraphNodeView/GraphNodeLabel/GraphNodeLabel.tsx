import { StageTheme } from "../../../StageTheme/StageTheme";
import type { useVideoTokens } from "../../../../videoTheme/videoThemeHelpers";
import type { TextLayout } from "../../../layout/TextLayout";
import type { ReactNode } from "react";

type Props = {
  cardTitle: ReturnType<typeof useVideoTokens>["text"]["stage"]["cardTitle"];
  label: ReturnType<typeof TextLayout.fitTextLines>;
};
/** Renders graph node label. */
export function GraphNodeLabel({
  cardTitle,
  label,
}: Readonly<Props>): ReactNode {
  return (
    <div
      style={{
        fontSize: label.fontSize,
        ...StageTheme.getStageTextStyle({
          role: cardTitle,
          fields: ["fontWeight", "lineHeight"],
          sizePx: label.fontSize,
        }),
        overflowWrap: "anywhere",
      }}
    >
      {label.lines.map((line, i) => {
        // prettier-ignore
        // These stateless text nodes are fixed
        // wrapped-line slots within one keyed node.
        // Duplicate lines are valid.
        // react-doctor-disable-next-line no-array-index-as-key
        return <div key={i}>{line}</div>;
      })}
    </div>
  );
}
