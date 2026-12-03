import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Group, Stack, Text, TextInput } from "@mantine/core";
import { useState } from "react";
import { UserClient } from "@/clients/UserClient";
import { notifyError, notifySuccess } from "@/utils/notifications/notify";
import type { UserProfile } from "$/models/User/UserProfile";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ChangeEvent, FormEvent } from "react";

type Props = {
  profileId: UserProfile.Id;
  workspaceId: Workspace.Id;
  currentDisplayName: string;
  workspaceName: string;
  isInMultipleWorkspaces: boolean;
};

type DisplayNameFormOptions = {
  profileId: UserProfile.Id;
  workspaceId: Workspace.Id;
  currentDisplayName: string;
};

type DisplayNameFormState = {
  value: string;
  isSaving: boolean;
  isSubmitDisabled: boolean;
  onChange: (event: ChangeEvent<HTMLInputElement>) => void;
  onSubmit: (event: FormEvent) => void;
};

function useDisplayNameForm(
  options: DisplayNameFormOptions,
): DisplayNameFormState {
  const { profileId, workspaceId, currentDisplayName } = options;
  const [value, setValue] = useState(currentDisplayName);
  const trimmed = value.trim();
  const isDirty = trimmed !== currentDisplayName;
  const { t } = useLingui();

  const [saveProfile, isSaving] = UserClient.useUpdateProfile({
    queryToInvalidate: UserClient.QueryKeys.getProfile({ workspaceId }),
    onSuccess: (updated) => {
      setValue(updated.displayName);
      notifySuccess({
        title: t`Display name updated`,
        message: t`Saved as "${updated.displayName}".`,
      });
    },
    onError: (error) => {
      notifyError({
        title: t`Failed to update display name`,
        message: error.message,
      });
    },
  });

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!isDirty || trimmed.length === 0 || isSaving) {
      return;
    }
    saveProfile({ profileId, data: { displayName: trimmed } });
  };

  const onChange = (event: ChangeEvent<HTMLInputElement>) => {
    setValue(event.currentTarget.value);
  };

  return {
    value,
    isSaving,
    isSubmitDisabled: !isDirty || trimmed.length === 0,
    onChange,
    onSubmit,
  };
}

/** Edits the user's workspace-scoped display name. */
export function DisplayNameSection(props: Readonly<Props>): JSX.Element {
  const { workspaceName, isInMultipleWorkspaces } = props;
  const { t } = useLingui();
  const form = useDisplayNameForm(props);

  return (
    <Stack gap="xs">
      <Stack gap={2}>
        <Text fw={600}>
          <Trans>Display name</Trans>
        </Text>
        <Text c="dimmed" size="sm">
          <Trans>The name other members see in {workspaceName}.</Trans>
        </Text>
      </Stack>
      <form onSubmit={form.onSubmit}>
        <Group gap="xs" align="flex-start" wrap="nowrap">
          <TextInput
            flex={1}
            value={form.value}
            onChange={form.onChange}
            placeholder={t`Your name`}
            aria-label={t`Display name`}
            maxLength={80}
          />
          <Button
            type="submit"
            loading={form.isSaving}
            disabled={form.isSubmitDisabled}
          >
            <Trans>Save</Trans>
          </Button>
        </Group>
      </form>
      {isInMultipleWorkspaces ? (
        <Text c="dimmed" size="xs">
          <Trans>
            This name only applies in {workspaceName}. Your other workspaces
            keep their own.
          </Trans>
        </Text>
      ) : null}
    </Stack>
  );
}
