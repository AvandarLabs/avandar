import { SketchedShape } from "../../primitives/SketchedShape";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getRehearsalFromFrame } from "./getRehearsalFromFrame";
import { getSchoolTransitionRehearsalTextSlots } from "./getSchoolTransitionRehearsalTextSlots/getSchoolTransitionRehearsalTextSlots";
import { PracticeInterior } from "./PracticeInterior/PracticeInterior";
import { PracticePeople } from "./PracticePeople/PracticePeople";
import { SchoolRehearsalCheckedLabel } from "./SchoolRehearsalCheckedLabel";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./SchoolTransitionRehearsal.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: Input };

function _getHeaderEntries(input: Readonly<Input>): Array<[string, string]> {
  return [
    ["labels.example", input.labels.example],
    ["labels.setting", input.labels.setting],
    ["labels.practice", input.labels.practice],
    ["labels.choice", input.labels.choice],
    ["people.learner", input.people.learner],
    ["people.companion", input.people.companion],
  ];
}

/**
 * A learner rehearses two physical stops with their authored companion choice.
 */
export function SchoolTransitionRehearsal({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const slots = getSchoolTransitionRehearsalTextSlots({ input, theme });
  const scene = getRehearsalFromFrame({ frame, input, motion });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <g>
          {_getHeaderEntries(input).map(([slotId, text]) => {
            return (
              <SchoolRehearsalCheckedLabel
                key={slotId}
                slotId={slotId}
                text={text}
              />
            );
          })}
        </g>
        <PracticeInterior
          input={input}
          doorWidth={scene.doorWidth}
          accent={accent}
          finalStep={scene.finalStep}
        />
        <PracticePeople input={input} scene={scene} accent={accent} />
        <SketchedShape
          shape={{
            kind: "path",
            d: `M${scene.learnerX} 515 V523 H48 V530 M${scene.companionX} 417 V526 H515 V530`,
          }}
          profile={tokens.sketch.shape}
          fill="none"
          stroke={accent}
          opacity={tokens.alpha.ghost}
        />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
