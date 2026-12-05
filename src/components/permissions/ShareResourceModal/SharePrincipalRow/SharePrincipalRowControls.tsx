import { Tooltip } from "@avandar/ui";
import { useLingui } from "@lingui/react/macro";
import { ActionIcon, Select } from "@mantine/core";
import { IconX } from "@tabler/icons-react";
import { roleSelectTooltip } from "../copy/roleSelectTooltip";
import { useShareRoleOptions } from "../useShareRoleOptions";
import { ShareGroupAppAccessCheckbox } from "./ShareGroupAppAccessCheckbox";
import type { RoleLevel } from "$/models/Permissions/Permissions.types";
import type {
  ResourceShareRow,
  ResourceType,
} from "@/clients/permissions/ResourceShareClient";

type Props = {
  share: ResourceShareRow;
  displayName: string;
  resourceType: ResourceType;
  isReadOnly: boolean;
  onRoleChange: (role: RoleLevel) => void;
  onToggleRequiresAppAccess?: (requiresAppAccess: boolean) => void;
  onRemove: () => void;
};

function _forwardRoleChange(
  onRoleChange: (role: RoleLevel) => void,
): (value: string | null) => void {
  return (value) => {
    if (value) {
      onRoleChange(value as RoleLevel);
    }
  };
}

/** Role selector, group app-access checkbox, and remove button for a share. */
export function SharePrincipalRowControls(props: Props): JSX.Element {
  const { share, displayName, resourceType, isReadOnly } = props;
  const { t } = useLingui();
  // Aliased so the Lingui placeholder stays `{name}`, matching the msgid
  // these tooltips already had before the copy moved inline.
  const name = displayName;
  const isGroup = share.principalType === "user_group";
  const roleOptions = useShareRoleOptions();

  return (
    <>
      <Tooltip label={roleSelectTooltip()}>
        <Select
          w={120}
          disabled={isReadOnly}
          data={roleOptions}
          value={share.role}
          allowDeselect={false}
          onChange={_forwardRoleChange(props.onRoleChange)}
          aria-label={t`Role for ${displayName}`}
        />
      </Tooltip>
      {isGroup && props.onToggleRequiresAppAccess ? (
        <ShareGroupAppAccessCheckbox
          displayName={displayName}
          resourceType={resourceType}
          isChecked={share.requiresAppAccess}
          isDisabled={isReadOnly}
          onChange={props.onToggleRequiresAppAccess}
        />
      ) : null}
      <Tooltip label={t`Remove access for ${name}.`}>
        <ActionIcon
          variant="subtle"
          color="neutral"
          disabled={isReadOnly}
          onClick={props.onRemove}
          aria-label={t`Remove access for ${displayName}`}
        >
          <IconX size={16} />
        </ActionIcon>
      </Tooltip>
    </>
  );
}
