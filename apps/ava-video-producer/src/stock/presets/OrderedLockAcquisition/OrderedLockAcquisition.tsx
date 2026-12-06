import { prop } from "@avandar/utils";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { LockKeys } from "./LockKeys";
import { LockOperationLayer } from "./LockOperationLayer";
import { LockReaches } from "./LockReaches";
import { LockResource } from "./LockResource";
import { LockSceneCopy } from "./LockSceneCopy";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./OrderedLockAcquisition.schema";
import type { ReactNode } from "react";
/** Frame-driven authored study props. */
export type Props = GraphicProps & { input: Input };
/** Opposite request strips become a single exclusive acquisition sequence. */
export function OrderedLockAcquisition({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  return (
    <g data-canonical-order={input.resources.map(prop("id")).join(",")}>
      <LockSceneCopy {...{ input, frame }} />
      {input.resources.map((resource, index) => {
        return (
          <LockResource
            key={resource.id}
            {...{ resource, index, tokens, scales }}
          />
        );
      })}
      {frame < 53 ? <LockReaches {...{ input, tokens, atomic }} /> : null}
      <LockOperationLayer {...{ input, frame, accent }} />
      <LockKeys
        {...{
          input,
          frame,
          accent,
          tokens,
          scales,
          motion,
        }}
      />
    </g>
  );
}
