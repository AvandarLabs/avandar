import { AliquotLineage } from "./AliquotLineage";
import { AliquotTube } from "./AliquotTube/AliquotTube";
import { getAliquotFocus, type AliquotFocus } from "./getAliquotFocus";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { getAliquotAnimation } from "./getAliquotAnimation";
import type { Input } from "./SpecimenAliquotBalance.schema";
import type { AliquotLayout } from "./useAliquotLayout";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  frame: number;
  accent: string;
  motion: VideoMotion;
  animation: ReturnType<typeof getAliquotAnimation>;
  layout: AliquotLayout;
  /** How far each tube has appeared, the parent first. */
  getOpacity: (index: number) => number;
};

/** What each tube shows at one frame, the parent first. */
function _getTubes({
  input,
  frame,
  animation: { schedule, remainder, aliquots },
  focus,
}: Readonly<
  Pick<Props, "input" | "frame" | "animation"> & {
    focus: AliquotFocus | undefined;
  }
>) {
  return [
    {
      name: "parent",
      tube: input.parent,
      fieldPath: ["parent"],
      volume: remainder,
      isFilled: true,
      activeOpacity: focus?.parentOpacity ?? 0,
    },
    ...input.aliquots.map((tube, index) => {
      return {
        name: `aliquot-${index}`,
        tube,
        fieldPath: ["aliquots", index],
        volume: aliquots[index],
        isFilled: frame >= schedule.transfers[index].start,
        activeOpacity: focus?.child === index ? focus.childOpacity : 0,
      };
    }),
  ];
}

/** The parent and its children on one baseline, with the active pair marked. */
export function AliquotTubes({
  input,
  frame,
  accent,
  motion,
  animation,
  layout,
  getOpacity,
}: Readonly<Props>): ReactNode {
  const { schedule } = animation;
  const focus = getAliquotFocus({ schedule, frame, motion });
  return (
    <>
      {input.showLineage ? (
        <g data-opening="lineage" opacity={getOpacity(input.aliquots.length)}>
          <AliquotLineage
            aliquots={input.aliquots}
            tubeXs={layout.tubeXs}
            focus={focus}
          />
        </g>
      ) : undefined}
      {_getTubes({ input, frame, animation, focus }).map(
        ({ name, ...tube }, index) => {
          return (
            <g key={name} data-opening={name} opacity={getOpacity(index)}>
              <AliquotTube
                {...tube}
                {...{ layout, accent }}
                parentId={input.parent.id}
                showIdentity={input.showLineage}
                x={layout.tubeXs[index]}
              />
            </g>
          );
        },
      )}
    </>
  );
}
