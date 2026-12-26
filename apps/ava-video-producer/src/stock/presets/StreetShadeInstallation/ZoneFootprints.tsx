import { ShadeFootprint } from "./ShadeFootprint/ShadeFootprint";
import type { Input } from "./StreetShadeInstallation.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; zoneId: string };

/** Paints each installation assigned to the current zone. */
export function ZoneFootprints({
  input,
  frame,
  zoneId,
}: Readonly<Props>): ReactNode {
  return (
    <>
      {input.installations.map((item, itemIndex) => {
        return item.zoneId === zoneId ? (
          <ShadeFootprint
            key={item.id}
            input={input}
            index={itemIndex}
            frame={frame}
          />
        ) : undefined;
      })}
    </>
  );
}
