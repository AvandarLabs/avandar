import { Trans, useLingui } from "@lingui/react/macro";
import { Button, NumberInput } from "@mantine/core";
import { useState } from "react";
import type { AxisTick } from "@/workers/pdfSniff/calibrateAxis/calibrateAxis";
import type { ReactNode } from "react";

type PdfPoint = { x: number; y: number };

type Props = {
  points: readonly PdfPoint[];
  onApply: (hints: readonly AxisTick[]) => void;
};

function _toNumber(value: string | number): number | undefined {
  if (value === "") {
    return undefined;
  }
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function _hintsFrom({
  points,
  firstValue,
  secondValue,
}: {
  points: readonly PdfPoint[];
  firstValue: string | number;
  secondValue: string | number;
}): readonly AxisTick[] | undefined {
  const first = _toNumber(firstValue);
  const second = _toNumber(secondValue);
  if (points.length < 2 || first === undefined || second === undefined) {
    return undefined;
  }
  return [
    { position: points[0]!.y, value: first },
    { position: points[1]!.y, value: second },
  ];
}

/** Numeric value inputs and Apply button once two y-axis ticks are picked. */
export function PdfAxisTickInputs({
  points,
  onApply,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const [firstValue, setFirstValue] = useState<string | number>("");
  const [secondValue, setSecondValue] = useState<string | number>("");
  const hints = _hintsFrom({ points, firstValue, secondValue });

  return (
    <>
      <NumberInput
        size="xs"
        label={t`First tick value`}
        value={firstValue}
        onChange={setFirstValue}
      />
      <NumberInput
        size="xs"
        label={t`Second tick value`}
        value={secondValue}
        onChange={setSecondValue}
      />
      <Button
        size="xs"
        disabled={hints === undefined}
        onClick={() => {
          if (hints !== undefined) {
            onApply(hints);
          }
        }}
      >
        <Trans>Apply calibration</Trans>
      </Button>
    </>
  );
}
