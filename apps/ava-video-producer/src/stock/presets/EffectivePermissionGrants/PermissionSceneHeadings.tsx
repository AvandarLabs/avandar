import { PickerLabel } from "../GroupedValuePicker/PickerLabel";
import { usePickerType } from "../GroupedValuePicker/usePickerType";
import { RESTRICTION_MESSAGE } from "./EffectivePermissionGrants.controls";
import type { Input } from "./EffectivePermissionGrants.schema";
import type { ReactNode } from "react";

type Props = { input: Input };

const RESOURCE = { x: 55, y: 55, bottom: 94, width: 820, maxLines: 2 };
const RESTRICTION = {
  x: 55,
  y: 112,
  bottom: 142,
  width: 620,
  maxLines: 2,
  text: RESTRICTION_MESSAGE.message,
};

/** The resource and its restriction, independent of the grants. */
export function PermissionSceneHeadings({
  input: { labels, restricted },
}: Readonly<Props>): ReactNode {
  const resource = { ...RESOURCE, text: labels.resource };
  const resourceType = usePickerType({ step: "2xl", rooms: [resource] });
  const restrictionType = usePickerType({ step: "xs", rooms: [RESTRICTION] });
  return (
    <g>
      <PickerLabel
        {...resource}
        type={resourceType}
        fit={{ slotId: "labels.resource", fieldPath: ["labels", "resource"] }}
      />
      {restricted ? (
        <PickerLabel
          {...RESTRICTION}
          type={restrictionType}
          fit={{ slotId: "restricted.label", fieldPath: ["restricted"] }}
        />
      ) : undefined}
    </g>
  );
}
