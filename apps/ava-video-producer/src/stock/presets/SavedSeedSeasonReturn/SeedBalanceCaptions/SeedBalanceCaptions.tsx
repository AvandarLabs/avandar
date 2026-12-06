import { getSeedBalanceCaptionsLayout } from "./getSeedBalanceCaptionsLayout";
import { SeedBalanceRow, type BalanceRowData } from "./SeedBalanceRow";
import type { getSeedSceneFromFrame } from "../getSeedSceneFromFrame";
import type { Input } from "../SavedSeedSeasonReturn.schema.ts";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  scene: ReturnType<typeof getSeedSceneFromFrame>;
  frame: number;
};
/**
 * Final accounting replaces the reserved subtotal with the unsown remainder.
 */
export function SeedBalanceCaptions(props: Readonly<Props>): ReactNode {
  const presentation = getSeedBalanceCaptionsLayout(props);
  const rows = _getBalanceRows(props, presentation);
  return (
    <g>
      {rows.map((row) => {
        return <SeedBalanceRow key={row.nameFit.slotId} {...row} />;
      })}
    </g>
  );
}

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

function _getBalanceRows(
  props: Readonly<Props>,
  presentation: ReturnType<typeof getSeedBalanceCaptionsLayout>,
): BalanceRowData[] {
  const { frame, input, scene } = props;
  const { balanceLabels, crop } = input;
  const namePaths = [
    frame < 12 ? ["crop", "label"] : ["balanceLabels", "currentUse"],
    ["balanceLabels", scene.hasCompletedSowing ? "remaining" : "reserved"],
    ["balanceLabels", "storageLoss"],
    ["balanceLabels", "sown"],
  ];
  const nameStates = [
    [crop.label, balanceLabels.currentUse],
    [balanceLabels.reserved, balanceLabels.remaining],
  ];
  const quantities = _getQuantityStates(scene);

  return presentation.names.map((name, index) => {
    const namePath = namePaths[index];
    const nameFit = {
      slotId: `balances.${index}.label`,
      fieldPath: namePath,
      envelopeTexts: nameStates[index],
    };
    const quantityFit = {
      slotId: `quantity.${index}`,
      fieldPath: ["crop"],
      envelopeTexts: quantities[index].map((value) => {
        return `${value / 100} ${crop.unitLabel}`;
      }),
    };
    return {
      name,
      nameFit,
      x: 48 + index * 230,
      quantity: `${presentation.values[index] / 100} ${crop.unitLabel}`,
      quantityFit,
      showQuantities: input.showQuantities,
    };
  });
}
