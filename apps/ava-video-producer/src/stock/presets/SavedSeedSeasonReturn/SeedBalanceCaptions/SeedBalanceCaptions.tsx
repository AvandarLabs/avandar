import { getSeedBalanceCaptionsLayout } from "./getSeedBalanceCaptionsLayout";
import { SeedBalanceRow } from "./SeedBalanceRow";
import type { SlotWitness } from "../../../textFit/measureSlotForPaint";
import type { getSeedSceneFromFrame } from "../getSeedSceneFromFrame";
import type { Input } from "../SavedSeedSeasonReturn.schema.ts";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  scene: ReturnType<typeof getSeedSceneFromFrame>;
  frame: number;
};

function _getQuantityStates(
  scene: Props["scene"],
): ReadonlyArray<readonly number[]> {
  return [
    [scene.harvest, scene.current],
    [0, scene.reserve, scene.reserve - scene.loss, scene.remaining],
    [0, scene.loss],
    [0, scene.sown],
  ];
}

function _getBalanceNames(input: Input): ReadonlyArray<readonly SlotWitness[]> {
  const { balanceLabels, crop } = input;
  const captions = [
    [
      [crop.label, "crop", "label"],
      [balanceLabels.currentUse, "balanceLabels", "currentUse"],
    ],
    [
      [balanceLabels.reserved, "balanceLabels", "reserved"],
      [balanceLabels.remaining, "balanceLabels", "remaining"],
    ],
    [[balanceLabels.storageLoss, "balanceLabels", "storageLoss"]],
    [[balanceLabels.sown, "balanceLabels", "sown"]],
  ];
  return captions.map((states, index) => {
    return states.map(([text, ...fieldPath]) => {
      return {
        text,
        fieldPath,
        slotId: `balances.${index}.${fieldPath.join(".")}`,
      };
    });
  });
}

function _getBalanceRows({
  props,
  presentation,
}: Readonly<{
  props: Readonly<Props>;
  presentation: ReturnType<typeof getSeedBalanceCaptionsLayout>;
}>): ReadonlyArray<Parameters<typeof SeedBalanceRow>[0]> {
  const { input, scene } = props;
  const names = _getBalanceNames(input);
  const quantities = _getQuantityStates(scene);
  return names.map((witnesses, index) => {
    const {
      text: name,
      slotId,
      fieldPath,
    } = witnesses[presentation.activeNameIndexes[index]];
    const quantityFit = {
      slotId: `quantity.${index}`,
      fieldPath: ["crop"],
      envelopeTexts: quantities[index].map((value) => {
        return `${value / 100} ${input.crop.unitLabel}`;
      }),
    };
    return {
      name,
      nameFit: { slotId, fieldPath },
      witnesses,
      x: 48 + index * 230,
      quantity: `${presentation.values[index] / 100} ${input.crop.unitLabel}`,
      quantityFit,
      showQuantities: input.showQuantities,
    };
  });
}

/**
 * Final accounting replaces the reserved subtotal with the unsown remainder.
 */
export function SeedBalanceCaptions(props: Readonly<Props>): ReactNode {
  const presentation = getSeedBalanceCaptionsLayout(props);
  const rows = _getBalanceRows({ props, presentation });
  return (
    <g>
      {rows.map((row) => {
        return <SeedBalanceRow key={row.nameFit.slotId} {...row} />;
      })}
    </g>
  );
}
