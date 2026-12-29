import { Tooltip } from "@avandar/ui";
import { Trans, useLingui } from "@lingui/react/macro";
import { Badge, Group, Text } from "@mantine/core";
import { IconTag, IconUser } from "@tabler/icons-react";
import { resourceTypeLabel } from "$/copy/resourceTypeLabel";
import { SharePrincipalRowControls } from "./SharePrincipalRowControls";
import type { RoleLevel } from "$/models/Permissions/Permissions.types";
import type {
  ResourceShareRow,
  ResourceType,
} from "@/clients/permissions/ResourceShareClient";

type Props = {
  share: ResourceShareRow;
  displayName: string;
  resourceType: ResourceType;
  isOwnerRow?: boolean;
  /**
   * Renders the row without any way to change it. Set for a viewer of the
   * modal who may publish but may not hand out access.
   */
  isReadOnly?: boolean;
  onRoleChange: (role: RoleLevel) => void;
  onToggleRequiresAppAccess?: (requiresAppAccess: boolean) => void;
  onRemove: () => void;
};

/**
 * One row in the People-with-access list. Renders a user or user_group
 * principal with a role picker and (for groups only) a "Limit to app
 * access" intersection checkbox. Owner rows are read-only.
 */
export function SharePrincipalRow(props: Props): JSX.Element {
  const { share, displayName, resourceType } = props;
  const isOwnerRow = props.isOwnerRow ?? false;
  const isReadOnly = props.isReadOnly ?? false;
  const { t } = useLingui();
  const isGroup = share.principalType === "user_group";
  const resource = resourceTypeLabel(resourceType);

  return (
    <Group wrap="nowrap" align="center" gap="sm">
      {isGroup ? (
        <IconTag size={16} aria-hidden />
      ) : (
        <IconUser size={16} aria-hidden />
      )}
      <Text size="sm" flex={1}>
        {displayName}
      </Text>

      {isOwnerRow ? (
        <Tooltip
          label={t`The owner always has admin access. To change owner, use the ${resource} settings.`}
        >
          <Badge variant="light" color="neutral" tabIndex={0}>
            <Trans>Owner</Trans>
          </Badge>
        </Tooltip>
      ) : (
        <SharePrincipalRowControls
          share={share}
          displayName={displayName}
          resourceType={resourceType}
          isReadOnly={isReadOnly}
          onRoleChange={props.onRoleChange}
          onToggleRequiresAppAccess={props.onToggleRequiresAppAccess}
          onRemove={props.onRemove}
        />
      )}
    </Group>
  );
}
