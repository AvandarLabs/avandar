import { HabitatCheckedLabel } from "../HabitatCheckedLabel";
import type { Input } from "../HabitatCorridorReconnection.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
};

/** Renders the area unit label with authored geometry. */
export function HabitatLandBalanceAreaUnitLabel(
  _props: Readonly<Props>,
): ReactNode {
  return <HabitatCheckedLabel slotId="copy.areaUnit" />;
}
