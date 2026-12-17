import { LabelSlots } from "../../../../primitives/LabelSlots/LabelSlots";
import { SketchedShape } from "../../../../primitives/SketchedShape";
import { getRecognitionObjectLayout } from "./getRecognitionObjectLayout";
import { RecognitionArtifactGlyph } from "./RecognitionArtifactGlyph";
import { RecognitionObjectBody } from "./RecognitionObjectBody";
import type { useRecognitionObjectsPresentation } from "../useRecognitionObjectsPresentation";
import type { ComponentProps, ReactNode } from "react";

type Props = Pick<
  ReturnType<typeof useRecognitionObjectsPresentation>,
  "input" | "frame" | "accent" | "tokens" | "scales" | "motion" | "lineWidth"
> & {
  item: ReturnType<
    typeof useRecognitionObjectsPresentation
  >["input"]["contributions"][number];
  index: number;
};

function _getAuthorshipProps({
  props,
  x,
}: Readonly<{
  props: Readonly<Props>;
  x: number;
}>): ComponentProps<typeof LabelSlots> {
  const { input, index } = props;
  return {
    fits: [
      {
        slotId: `contributions.${index}.authorship`,
        fieldPath: ["people", "contributor"],
      },
    ],
    labels: [[input.people.contributor, x, 365, 180, 14, 3]],
  };
}

/** Render one recognition object. */
export function RecognitionObject(props: Readonly<Props>): ReactNode {
  const presentation = getRecognitionObjectLayout(props);

  const authorship = (
    <LabelSlots {..._getAuthorshipProps({ props, x: presentation.x })} />
  );
  return (
    <g
      key={props.item.id}
      data-contribution-id={props.item.id}
      opacity={props.motion.reveal(
        props.frame,
        16 + props.index * props.motion.stagger.list,
      )}
    >
      <g data-contribution-caption={props.item.id}>
        <LabelSlots
          fits={[
            {
              slotId: `contributions.${props.index}.label`,
              fieldPath: ["contributions", props.index, "label"],
            },
          ]}
          labels={[[props.item.label, presentation.x - 10, 145, 180, 16, 4]]}
        />
      </g>
      <RecognitionObjectBody {...presentation} />
      <RecognitionArtifactGlyph {...presentation} />
      {props.input.showAuthorshipTab ? (
        <g data-authorship-tab={props.item.id}>
          <SketchedShape
            shape={{ kind: "path", d: `M${presentation.x + 4} 330 v14 h150` }}
            profile={props.tokens.sketch.shape}
            fill="none"
            stroke={props.accent}
          />
          {authorship}
        </g>
      ) : presentation.focused ? (
        <g data-authorship-byline="true">{authorship}</g>
      ) : undefined}
    </g>
  );
}
