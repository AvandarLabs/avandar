import { ServiceLabels } from "./ServiceLabels";
import type { Input } from "../ChosenServiceAccess.schema";
import type { ServiceAccessLayout } from "../getServiceAccessLayout/getServiceAccessLayout";
import type { ReactNode } from "react";

type Props = { input: Input; layout: ServiceAccessLayout };

/** Room for a name between the choice above it and the sign under it. */
const NAME_ROOM = { y: 118, bottom: 158 };
/** Three doors stand closer together than two. */
const NAME_WIDTHS = { two: 280, three: 200 };

/** The name of each service, over its door. */
export function ServiceNames({ input, layout }: Readonly<Props>): ReactNode {
  const { services } = input;
  const labels = services.map(({ label }, index) => {
    return {
      ...NAME_ROOM,
      text: label,
      x: layout.entrances[index].x,
      width: services.length === 3 ? NAME_WIDTHS.three : NAME_WIDTHS.two,
      maxLines: 3,
      anchor: "middle" as const,
      fit: {
        slotId: `services.${index}.label`,
        fieldPath: ["services", index, "label"],
      },
    };
  });
  return <ServiceLabels step="xs" labels={labels} />;
}
