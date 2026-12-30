import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { Eyebrow } from "../../graphics-common/Eyebrow";
import { LEGACY_DISPLAY_COPY } from "../../presets/legacy/legacyDisplayCopy";
import { StatusBadge } from "./StatusBadge";
import type { Drawing } from "./StatusCycle.types";
import type { ReactNode } from "react";

type Props = Drawing;

/** Renders the status heading layer for StatusCycle. */
export function StatusHeading({
  accent,
}: Readonly<Pick<Props, "accent">>): ReactNode {
  return (
    <>
      <Eyebrow
        fit={{
          slotId: "displayCopy.statusCycle",
          fieldPath: ["displayCopy", "statusCycle"],
        }}
      >
        {getStockDisplayCopyFromDescriptor({
          descriptor: LEGACY_DISPLAY_COPY["status-cycle"].statusCycle,
        })}
      </Eyebrow>
      <StatusBadge color={accent} />
    </>
  );
}
