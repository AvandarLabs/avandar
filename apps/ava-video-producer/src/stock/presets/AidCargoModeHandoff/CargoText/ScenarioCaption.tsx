import { CargoLabel } from "./CargoLabel";
import { useCargoLabelSlots } from "./useCargoLabelSlots";
import type { CargoLabelRoom } from "./cargoLabel.types";
import type { ReactNode } from "react";

type Props = { text: string };

/** What the scene is about, along the top. */
export function ScenarioCaption({ text }: Readonly<Props>): ReactNode {
  const room: CargoLabelRoom = {
    slotId: "scenarioCaption",
    fieldPath: ["scenarioCaption"],
    text,
    x: 40,
    anchor: "start",
    width: 880,
    maxLines: 2,
    top: 25.5,
    bottom: 104,
  };
  const [slot] = useCargoLabelSlots({
    size: { step: "md", usual: 16 },
    places: [[room]],
  });
  return <CargoLabel slot={slot} />;
}
