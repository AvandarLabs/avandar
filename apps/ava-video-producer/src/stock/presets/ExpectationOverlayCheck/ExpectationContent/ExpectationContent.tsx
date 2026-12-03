import { ExpectationStation } from "../ExpectationStation/ExpectationStation";
import { ExpectationHeading } from "./ExpectationHeading";
import type { GraphicProps } from "../../../graphics-common/graphicCommon.types";
import type { Input } from "../ExpectationOverlayCheck.schema";
import type { ReactNode } from "react";

/** Inputs used by ExpectationContent for its parent scene. */
type Props = GraphicProps & { input: Input };

/** Renders ExpectationOverlayCheck inside its checked text context. */
export function ExpectationContent({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  return (
    <g>
      <ExpectationHeading />
      {input.tests.map((item, index) => {
        return (
          <ExpectationStation
            key={item.id}
            item={item}
            index={index}
            frame={frame}
            input={input}
            accent={accent}
          />
        );
      })}
    </g>
  );
}
