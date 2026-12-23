import { useMemo } from "react";
import { ContinuityAppearanceContext } from "../ContinuityAppearanceContext/ContinuityAppearanceContext";
import { CONTINUITY_STAGE } from "../continuityStage";
import { ContinuityToken } from "../ContinuityToken/ContinuityToken";
import { ContinuityHandoff } from "./ContinuityHandoff/ContinuityHandoff";
import { hasBeatHandoff } from "./ContinuityHandoff/hasBeatHandoff";
import css from "./ContinuityScene.module.css";
import { ContinuitySceneStatus } from "./ContinuitySceneStatus/ContinuitySceneStatus";
import { ContinuitySequence } from "./ContinuitySequence";
import { getReleasedPlan } from "./getReleasedPlan";
import { TitleLaneScope } from "./TitleLaneScope";
import { useContinuityScene } from "./useContinuityScene";
import type { ProductSceneRenderer } from "../../storyboard/StoryFilm/ShotView";
import type { ContinuityPlan } from "../continuitySchema/continuitySchema";
import type { ReactNode } from "react";

type Props = {
  plan: ContinuityPlan;
  frame: number;
  productScene?: ProductSceneRenderer;
};
/**
 * Overlap-aware sequence of motions, product demonstrations and explanatory
 * composites, drawn in the surrounding video theme.
 */
export function ContinuityScene({
  plan: authoredPlan,
  frame,
  productScene,
}: Readonly<Props>): ReactNode {
  const plan = useMemo(() => {
    return getReleasedPlan(authoredPlan);
  }, [authoredPlan]);
  const { evidenceChip, bar, duration, ...sequence } = useContinuityScene({
    plan,
  });

  const film = (
    <ContinuitySequence {...sequence} {...{ plan, frame, productScene }} />
  );

  return (
    <ContinuityAppearanceContext.Provider value={plan}>
      <div
        className={css.continuitySceneStage}
        style={{
          width: CONTINUITY_STAGE.width,
          height: CONTINUITY_STAGE.height,
        }}
      >
        <TitleLaneScope plan={plan}>
          {plan.beats.some(hasBeatHandoff) ? (
            <>
              {film}
              <ContinuityHandoff {...sequence} {...{ plan, frame }} />
            </>
          ) : (
            film
          )}
        </TitleLaneScope>
        <TitleLaneScope plan={plan}>
          <ContinuityToken plan={plan} frame={frame} />
        </TitleLaneScope>
        <ContinuitySceneStatus
          {...{ plan, frame, evidenceChip, bar, duration }}
        />
      </div>
    </ContinuityAppearanceContext.Provider>
  );
}
