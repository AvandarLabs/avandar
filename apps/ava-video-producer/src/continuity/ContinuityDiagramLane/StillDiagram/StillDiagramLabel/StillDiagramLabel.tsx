import { StageTheme } from "../../../../scenes/StageTheme/StageTheme";
import { useVideoTokens } from "../../../../videoTheme/videoThemeHelpers";
import css from "./StillDiagramLabel.module.css";
import type { StillDiagramLayout } from "../getStillDiagramLayout/getStillDiagramLayout";
import type { ReactNode } from "react";

type Props = { label: StillDiagramLayout["label"] };

/** The label on a `StillDiagram` card, in lines that are already fitted. */
export function StillDiagramLabel({ label }: Readonly<Props>): ReactNode {
  const { floatingLabel: role } = useVideoTokens().text.stage;
  return (
    <div
      className={css.stillDiagramLabel}
      style={{
        ...StageTheme.getStageTextStyle({ role, sizePx: label.fontSize }),
        left: label.x,
        top: label.y,
        width: label.width,
        // Classic's style keeps the role's own size.
        fontSize: label.fontSize,
        lineHeight: label.lineHeight,
      }}
    >
      {label.lines.join("\n")}
    </div>
  );
}
