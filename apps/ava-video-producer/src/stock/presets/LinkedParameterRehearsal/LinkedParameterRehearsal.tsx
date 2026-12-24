import { VIDEO_FONT_REGISTRY } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getCouplingGapsFromRows } from "./getCouplingGapsFromRows";
import {
  getRehearsalStateFromInputAndFrame,
  getRowOpacityFromFrame,
  getSourceValuesFromInput,
  type SourceValue,
} from "./getRehearsalStateFromInputAndFrame";
import { getRowsFromInput } from "./getRowsFromInput";
import { RehearsalCoupling } from "./RehearsalCoupling";
import { RehearsalRow } from "./RehearsalRow";
import { RehearsalTitles } from "./RehearsalTitles";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./LinkedParameterRehearsal.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & {
  input: Input;
};

/** Every value whose text has to fit, whatever frame is drawn. */
function _getWitnesses({
  role,
  ...rehearsal
}: Readonly<{
  input: Input;
  motion: VideoMotion;
  role: ResolvedTypeStyle;
}>): SourceValue[] {
  /* oxlint-disable-next-line video-theme/no-preset-profile-branches --
     Classic checks only the value on screen, so it needs no others. */
  return VIDEO_FONT_REGISTRY[role.fontId].source === "curated"
    ? getSourceValuesFromInput(rehearsal)
    : [];
}

/**
 * One input goes to its trial value and back. The outputs tied to it follow
 * their rules at the same time, and the others never move.
 */
export function LinkedParameterRehearsal({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const motion = GraphicThemeHooks.useGraphicMotion();
  const state = getRehearsalStateFromInputAndFrame({ frame, input, motion });
  const witnesses = _getWitnesses({ input, motion, role });
  const rows = getRowsFromInput({ input, state, witnesses, role });
  const opacities = rows.map((_row, row) => {
    const numRows = rows.length;
    return getRowOpacityFromFrame({ frame, row, numRows, motion });
  });
  return (
    <>
      {rows.slice(1).map(({ key, outputId, isFixed, pointerX }, index) => {
        return isFixed || outputId === undefined ? undefined : (
          <g key={key} opacity={opacities[index + 1]}>
            <RehearsalCoupling
              id={outputId}
              {...{ index, pointerX, accent }}
              sourceX={rows[0].pointerX}
              gaps={getCouplingGapsFromRows({ rows, index })}
            />
          </g>
        );
      })}
      {rows.map(({ key, pointerX: _pointerX, ...row }, index) => {
        return (
          <g key={key} opacity={opacities[index]}>
            <RehearsalRow
              {...row}
              {...{ state, accent }}
              showsBaseline={input.showBaselineMarkers}
            />
          </g>
        );
      })}
      <g opacity={opacities[0]}>
        <RehearsalTitles {...{ frame, input, accent }} />
      </g>
    </>
  );
}
