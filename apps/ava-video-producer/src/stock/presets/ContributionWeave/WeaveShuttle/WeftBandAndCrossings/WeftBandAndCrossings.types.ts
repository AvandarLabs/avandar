import type { FitText } from "../../../../primitives/FitText/FitText";
import type { Input } from "../../ContributionWeave.schema";
import type { WeaveCrossing } from "../../WeaveCrossing";
import type { ComponentProps } from "react";

/** One band of the weft, what crosses it, and its label. */
export type WeftBandProps = {
  contributor: Input["weft"][number];
  input: Input;
  pattern: string;
  clipId: string;
  band: { x: number; y: number; width: number; height: number };
  end: { x: number; y: number; width: number; height: number; fill: string };
  label: ComponentProps<typeof FitText>;
  crossingProps: Omit<ComponentProps<typeof WeaveCrossing>, "warp" | "column">;
};
