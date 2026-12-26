import { matchLiteral } from "@avandar/utils";
import { msg } from "@lingui/core/macro";
import { Trans, useLingui } from "@lingui/react/macro";
import { Box, Group, Stack, Text } from "@mantine/core";
import { appLabel } from "$/copy/appLabel";
import { resourceTypeLabel } from "$/copy/resourceTypeLabel";
import { NuxAnchors } from "@/components/Nux/NuxAnchors/NuxAnchors";
import { usePublishNuxGeneralAccessFact } from "@/components/Nux/NuxTour/usePublishNuxGeneralAccessFact/usePublishNuxGeneralAccessFact";
import { GeneralAccessModule } from "../GeneralAccessModule/GeneralAccessModule";
import { getAppTypeFromResourceType } from "../getAppTypeFromResourceType/getAppTypeFromResourceType";
import { GeneralAccessSelect } from "./GeneralAccessSelect";
import { ShareWorkspaceRoleSelect } from "./ShareWorkspaceRoleSelect";
import type { RoleLevel } from "$/models/Permissions/Permissions.types";
import type { GeneralAccessValue } from "../GeneralAccessModule/GeneralAccessModule";
import type { ResourceType } from "@/clients/permissions/ResourceShareClient";
import type { I18n } from "@lingui/core";
import type { ReactNode } from "react";

// Only one `ShareGeneralAccess` renders per modal, so a static id is safe:
// there is no risk of two instances colliding in the same document.
const _PUBLIC_OPTION_DISABLED_REASON_ID = "share-general-access-public-reason";

type Props = {
  resourceType: ResourceType;
  value: GeneralAccessValue;
  isOwner: boolean;
  isBusy: boolean;
  workspaceShareRole: RoleLevel | null;
  /** False for resource types with no published form; hides the option. */
  isPublicOptionAvailable: boolean;
  /** Set when the option is visible but not selectable. */
  publicOptionDisabledReason: string | undefined;
  onChange: (nextValue: GeneralAccessValue) => void;
  onWorkspaceRoleChange: (role: RoleLevel) => void;
};

type GetGeneralAccessTooltipOptions = {
  value: GeneralAccessValue;
  isOwner: boolean;
  app: string;
  resource: string;
  i18n: I18n;
};

/**
 * What the currently selected access shape actually means, spelled out for the
 * dropdown's tooltip.
 *
 * Takes `i18n` and resolves `msg` descriptors rather than taking the `t` from
 * `useLingui()`: a translate function threaded in as a parameter is a runtime
 * value the extractor cannot follow, so those sentences would never reach the
 * catalogs.
 */
function _getGeneralAccessTooltip(
  options: Readonly<GetGeneralAccessTooltipOptions>,
): string {
  const { value, isOwner, app, resource, i18n } = options;
  return matchLiteral(value, {
    private: () => {
      return isOwner
        ? i18n._(
            msg`Only you can access this ${resource}. Everyone else loses access, including workspace admins.`,
          )
        : i18n._(msg`Only the owner can make this ${resource} private.`);
    },
    restricted: () => {
      return i18n._(
        msg`Only the people and groups listed below can access this ${resource}.`,
      );
    },
    workspace: () => {
      return i18n._(
        msg`Every workspace member who can open the ${app} app gets this role on this ${resource}, in addition to whatever's listed below.`,
      );
    },
    public: () => {
      return i18n._(
        msg`Anyone with the link can view this ${resource}. People and groups below still control who can edit it.`,
      );
    },
  });
}

type GeneralAccessSelectPropsResult = {
  value: GeneralAccessValue;
  isBusy: boolean;
  onChange: (nextValue: GeneralAccessValue) => void;
  generalOptions: ReturnType<
    typeof GeneralAccessModule.makeDropdownOptionsFromLabels
  >;
  tooltip: string;
  ariaLabel: string;
  describedById: string | undefined;
  showFocusRing: boolean;
  showPublicOptionDisabledReason: boolean;
};

function useGeneralAccessSelectProps(
  props: Readonly<Props>,
): GeneralAccessSelectPropsResult {
  const { t, i18n } = useLingui();
  usePublishNuxGeneralAccessFact({
    resourceType: props.resourceType,
    displayedValue: props.value,
  });
  const app = appLabel(getAppTypeFromResourceType(props.resourceType));
  const resource = resourceTypeLabel(props.resourceType);
  const showPublicOptionDisabledReason =
    props.isPublicOptionAvailable &&
    props.publicOptionDisabledReason !== undefined;
  return {
    value: props.value,
    isBusy: props.isBusy,
    onChange: props.onChange,
    generalOptions: GeneralAccessModule.makeDropdownOptionsFromLabels({
      isOwner: props.isOwner,
      labels: {
        private: t`Only me`,
        restricted: t`Restricted`,
        workspace: t`Anyone in ${app}`,
        public: t`Anyone with the link`,
      },
      isPublicOptionAvailable: props.isPublicOptionAvailable,
      isPublicOptionDisabled: props.publicOptionDisabledReason !== undefined,
    }),
    tooltip: _getGeneralAccessTooltip({
      value: props.value,
      isOwner: props.isOwner,
      app,
      resource,
      i18n,
    }),
    ariaLabel: t`General access`,
    showFocusRing: props.isPublicOptionAvailable,
    describedById: showPublicOptionDisabledReason
      ? _PUBLIC_OPTION_DISABLED_REASON_ID
      : undefined,
    showPublicOptionDisabledReason,
  };
}

/**
 * "General access" section: a single dropdown over the three access shapes
 * (`Only me`, `Restricted`, and `Anyone in {AppLabel}`), plus a role picker
 * that only appears for the workspace-wide option.
 */
export function ShareGeneralAccess(props: Readonly<Props>): ReactNode {
  const { showPublicOptionDisabledReason, ...selectProps } =
    useGeneralAccessSelectProps(props);

  return (
    <Stack gap="xs">
      <Text fw={600} size="sm">
        <Trans>General access</Trans>
      </Text>
      <Group wrap="nowrap" align="flex-end" gap="sm">
        <Box flex={1} {...NuxAnchors.props(NuxAnchors.ids.generalAccessSelect)}>
          <GeneralAccessSelect {...selectProps} />
        </Box>
        {props.value === "workspace" ? (
          <Box {...NuxAnchors.props(NuxAnchors.ids.shareRoleSelect)}>
            <ShareWorkspaceRoleSelect
              role={props.workspaceShareRole}
              isDisabled={props.isBusy}
              onChange={props.onWorkspaceRoleChange}
            />
          </Box>
        ) : null}
      </Group>
      {showPublicOptionDisabledReason ? (
        <Text id={_PUBLIC_OPTION_DISABLED_REASON_ID} size="xs" c="dimmed">
          {props.publicOptionDisabledReason}
        </Text>
      ) : null}
      <Text size="xs" c="dimmed">
        <Trans>
          Controls the default for the rest of the workspace. People without app
          access still need a direct share below.
        </Trans>
      </Text>
    </Stack>
  );
}
