import { Tooltip } from "@avandar/ui";
import { useLingui } from "@lingui/react/macro";
import { Checkbox } from "@mantine/core";
import { appLabel } from "$/copy/appLabel";
import { getAppTypeFromResourceType } from "../getAppTypeFromResourceType/getAppTypeFromResourceType";
import type { ResourceType } from "@/clients/permissions/ResourceShareClient";

type Props = {
  displayName: string;
  resourceType: ResourceType;
  isChecked: boolean;
  isDisabled: boolean;
  onChange: (requiresAppAccess: boolean) => void;
};

/** Intersection checkbox limiting a group share to members with app access. */
export function ShareGroupAppAccessCheckbox(props: Props): JSX.Element {
  const { displayName, resourceType, isChecked, isDisabled, onChange } = props;
  const { t } = useLingui();
  const app = appLabel(getAppTypeFromResourceType(resourceType));

  return (
    <Tooltip
      label={t`When on, members of this group only get access if they already have ${app} access in the workspace. When off, every member of the group gets access here, even if they normally can't open ${app}.`}
      multiline
      w={320}
    >
      <Checkbox
        disabled={isDisabled}
        checked={isChecked}
        onChange={(event) => {
          onChange(event.currentTarget.checked);
        }}
        label={t`Limit to app access`}
        size="sm"
        aria-label={t`Limit ${displayName} to app access`}
      />
    </Tooltip>
  );
}
