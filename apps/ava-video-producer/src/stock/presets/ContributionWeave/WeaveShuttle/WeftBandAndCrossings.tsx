import { FitText } from "../../../primitives/FitText/FitText";
import { WeaveCrossing } from "../WeaveCrossing";
import type { Input } from "../ContributionWeave.schema";
import type { ComponentProps, ReactNode } from "react";

type Props = {
  contributor: Input["weft"][number];
  input: Input;
  pattern: string;
  clipId: string;
  band: { x: number; y: number; width: number; height: number };
  end: { x: number; y: number; width: number; height: number; fill: string };
  label: ComponentProps<typeof FitText>;
  crossingProps: Omit<ComponentProps<typeof WeaveCrossing>, "warp" | "column">;
};

/** Paints the band, crossings and labels for WeaveShuttle. */
export function WeftBandAndCrossings(options: Readonly<Props>): ReactNode {
  return (
    <>
      <defs>
        <clipPath id={options.clipId}>
          <rect {...options.band} />
        </clipPath>
      </defs>
      <rect
        data-weft-band={options.contributor.id}
        {...options.band}
        fill={options.pattern}
      />
      <g clipPath={`url(#${options.clipId})`}>
        {options.input.warp.map((warp, column) => {
          return (
            <WeaveCrossing
              key={warp.id}
              warp={warp}
              column={column}
              {...options.crossingProps}
            />
          );
        })}
      </g>
      {options.input.showContributorEnds ? (
        <rect data-contributor-end={options.contributor.id} {...options.end} />
      ) : undefined}
      {options.input.showLabels ? (
        <FitText
          {...options.label}
          fit={{
            slotId: `weft.${options.crossingProps.row}.label`,
            fieldPath: ["weft", options.crossingProps.row, "label"],
          }}
        />
      ) : undefined}
    </>
  );
}
