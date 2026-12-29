import { prop } from "@avandar/utils";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BatteryText } from "./BatteryText";
import { getFontSizeFromPlaces } from "./getFontSizeFromPlaces";
import type { TextFitHint } from "../../../textFit/textFit.types";
import type { BatteryTextPlace } from "./getBatteryTextLayout";
import type { ReactNode } from "react";

type Props = {
  texts: ReadonlyArray<{ place: BatteryTextPlace; fit: TextFitHint }>;
  /** The size of the texts' type step, if they are no plain labels. */
  themeSize?: number;
};

/** Texts of one kind, in the one size at which all of them fit. */
export function BatteryTextGroup({
  texts,
  themeSize,
}: Readonly<Props>): ReactNode {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const getPlaces = () => {
    return texts.map(prop("place"));
  };
  const fontSize = getFontSizeFromPlaces({ getPlaces, role, themeSize });
  return texts.map(({ place, fit }) => {
    return (
      <BatteryText key={fit.slotId} box={{ ...place, fontSize }} fit={fit} />
    );
  });
}
