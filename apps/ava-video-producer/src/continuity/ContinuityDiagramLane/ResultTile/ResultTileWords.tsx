import { StageTheme } from "../../../scenes/StageTheme/StageTheme";
import {
  useVideoProps,
  useVideoTokens,
} from "../../../videoTheme/videoThemeHelpers";
import { getStillLabelLayout } from "../StillDiagram/getStillLabelLayout/getStillLabelLayout";
import css from "./ResultTile.module.css";
import type { ContinuityAnchor } from "../../continuitySchema/continuitySchema";
import type { ReactNode } from "react";

type Props = {
  text: string;
  tile: ContinuityAnchor;
  /** Whether the text shows. Its place on the tile stays empty before. */
  isFilled: boolean;
};

/** The words and the amount in the middle of a `ResultTile`, on one line. */
export function ResultTileWords({
  text,
  tile,
  isFilled,
}: Readonly<Props>): ReactNode {
  const { floatingLabel: role } = useVideoTokens().text.stage;
  const { padding } = useVideoProps({ name: "FloatingLabel", props: {} });
  const { x = 0, y = 0 } = padding;
  const label = getStillLabelLayout({
    label: text,
    role,
    room: { width: tile.width - 2 * x, height: tile.height - 2 * y },
    isOneLine: true,
  });
  return (
    <div
      className={css.resultTileWords}
      data-result-tile={isFilled ? "filled" : "empty"}
      style={{
        ...StageTheme.getStageTextStyle({ role, sizePx: label.fontSize }),
        // Classic's style keeps the role's own size.
        fontSize: label.fontSize,
        lineHeight: label.lineHeight,
      }}
    >
      {isFilled ? label.lines.join("\n") : null}
    </div>
  );
}
