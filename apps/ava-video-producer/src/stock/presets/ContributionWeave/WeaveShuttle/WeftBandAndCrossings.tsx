import { FitText } from "../../../primitives/FitText/FitText";
import { WeaveCrossing } from "../WeaveCrossing";
import {
  getBandPath,
  getWeaveJoint,
  WEAVE_CUT_CLEARANCE,
} from "../weaveGeometry";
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

function _getWeftBandPath(options: Readonly<Props>): string {
  const {
    band,
    input,
    crossingProps: { row },
  } = options;
  const cuts = input.warp.map((_, column) => {
    const { patch, weftCut } = getWeaveJoint(input, row, column);
    return getBandPath({
      ...patch,
      x: patch.x - weftCut,
      width: patch.width + 2 * weftCut,
    });
  });
  return [getBandPath({ ...band, width: 530 }), ...cuts].join("");
}

function _ShuttleClippedBand(options: Readonly<Props>): ReactNode {
  const { band, clipId } = options;
  return (
    <>
      <defs>
        <clipPath id={clipId}>
          <rect
            data-weft-band={options.contributor.id}
            {...band}
            y={band.y - WEAVE_CUT_CLEARANCE}
            height={band.height + 2 * WEAVE_CUT_CLEARANCE}
          />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clipId})`}>
        <path
          fillRule="evenodd"
          fill={options.pattern}
          d={_getWeftBandPath(options)}
        />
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
    </>
  );
}

/** Paints the band, crossings and labels for WeaveShuttle. */
export function WeftBandAndCrossings(options: Readonly<Props>): ReactNode {
  const { contributor, input } = options;
  return (
    <>
      <_ShuttleClippedBand {...options} />
      {input.showContributorEnds ? (
        <rect data-contributor-end={contributor.id} {...options.end} />
      ) : undefined}
      {input.showLabels ? (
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
