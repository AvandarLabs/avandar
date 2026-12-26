import { Motion } from "../../../../motion";
import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { useTrayCompartmentPresentation } from "./useTrayCompartmentPresentation";

type Props = Pick<
  ReturnType<typeof useTrayCompartmentPresentation>,
  "scales" | "tokens" | "outlineEmphasis"
>;

/** Shares the painted tray box with its compartment labels. */
export function getTrayCompartmentBox({
  scales,
  tokens,
  outlineEmphasis,
}: Readonly<Props>): TextFitContainer {
  const strokeWidth = scales.stroke(
    Motion.mix({
      t: outlineEmphasis,
      from: tokens.stroke.hairline,
      to: tokens.stroke.default,
    }),
  );
  return {
    left: -65,
    top: 0,
    width: 130,
    height: 70,
    radius: scales.corner(tokens.corner.cell),
    stroke: strokeWidth / 2,
  };
}
