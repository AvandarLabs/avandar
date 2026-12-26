import { CueFadeIn } from "../../primitives/CueFadeIn/CueFadeIn";
import { FittedLabel } from "../../primitives/RoomyLabel/FittedLabel";
import { CategoryTallies } from "./CategoryTallies";
import { getInstallStateFromFrame } from "./getInstallStateFromFrame";
import { INSTALL_CUES } from "./installCues";
import { ROWS, TOOL_COLUMN } from "./installPlaces";
import { RetainedRecordStrip } from "./RetainedRecordStrip";
import { UtilitySocket } from "./UtilitySocket";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./PluginCapabilityInstall.schema";
import type { ReactNode } from "react";
/** A complete authored utility-installation study. */
export type Props = GraphicProps & { input: Input };
/**
 * A tool is added by choice. Only once it sits in its place does it read the
 * rows, one after another, and count each in its category.
 */
export function PluginCapabilityInstall({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const state = getInstallStateFromFrame({ frame, input });
  return (
    <g>
      <FittedLabel
        text={input.copy.workspace}
        fieldPath={["copy", "workspace"]}
        step="xl"
        {...{ x: ROWS.x + 10, y: 40, bottom: 60, width: 840, maxLines: 2 }}
      />
      <RetainedRecordStrip input={input} accent={accent} state={state} />
      <CueFadeIn
        frame={frame}
        cue={INSTALL_CUES.decided}
        last={INSTALL_CUES.told}
        step="reveal"
      >
        <FittedLabel
          text={input.installation.decisionLabel}
          fieldPath={["installation", "decisionLabel"]}
          step="xs"
          {...{ ...TOOL_COLUMN, y: 76, bottom: 109, maxLines: 3 }}
        />
      </CueFadeIn>
      <UtilitySocket {...{ input, frame, accent, state }} />
      {state.hasResult ? (
        <CategoryTallies {...{ input, accent, state }} />
      ) : null}
      <FittedLabel
        text={input.copy.example}
        fieldPath={["copy", "example"]}
        step="3xs"
        {...{ x: ROWS.x + 10, y: 583, bottom: 597, width: 840, maxLines: 1 }}
      />
    </g>
  );
}
