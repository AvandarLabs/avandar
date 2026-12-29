import { Trans, useLingui } from "@lingui/react/macro";
import { Divider, Title } from "@mantine/core";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { slugify } from "$/lib/strings/transformations";
import { WorkspaceClient } from "@/clients/WorkspaceClient";
import { AvaForm } from "@/components/forms/AvaForm/AvaForm";
import { SlugCheckMessage } from "@/components/forms/CreateWorkspaceForm/SlugCheckMessage";
import { SlugFieldStatusLine } from "@/components/forms/CreateWorkspaceForm/SlugFieldStatusLine";
import { SlugFormatMessage } from "@/components/forms/CreateWorkspaceForm/SlugFormatMessage";
import { SlugStatusIcon } from "@/components/forms/CreateWorkspaceForm/SlugStatusIcon";
import { getWorkspaceSlugFormatProblem } from "@/components/forms/getWorkspaceSlugFormatProblem/getWorkspaceSlugFormatProblem";
import { useWorkspaceSlugCheck } from "@/components/forms/useWorkspaceSlugCheck/useWorkspaceSlugCheck";
import { AppLinks } from "@/config/AppLinks/AppLinks";
import { notifySuccess } from "@/utils/notifications/notify";
import type { WorkspaceSlugCheck } from "@/components/forms/useWorkspaceSlugCheck/useWorkspaceSlugCheck";
import type { ReactNode } from "react";

type Props = {
  onSubmit?: (values: {
    workspaceName: string;
    workspaceIdentifier: string;
    fullName: string;
    displayName: string;
  }) => void;
  introText?: string;

  /** Called after the workspace is created */
  onWorkspaceCreated?: () => void;
};

/** How long to wait after the last keystroke before checking a slug. */
const SLUG_CHECK_DEBOUNCE_MS = 300;

/**
 * The live props for the slug input: a status icon at its trailing edge,
 * the error under it, and a success line in the same place when the slug
 * is free. Every state is also announced to screen readers. Spread into the
 * `workspaceSlug` field schema of `CreateWorkspaceForm`.
 */
function _getSlugFieldStatusProps(slugCheck: WorkspaceSlugCheck): {
  rightSection: ReactNode;
  error: ReactNode;
  inputContainer: (children: ReactNode) => ReactNode;
} {
  const { status } = slugCheck;
  const isError =
    status === "invalid" || status === "taken" || status === "failed";
  return {
    rightSection: <SlugStatusIcon status={status} />,
    error: isError ? <SlugCheckMessage slugCheck={slugCheck} /> : undefined,
    inputContainer: (children) => {
      return (
        <>
          {children}
          <SlugFieldStatusLine slugCheck={slugCheck} />
        </>
      );
    },
  };
}

type OwnerInfo = {
  fullName: string;
  displayName: string;
};

type CreateWorkspaceSubmitValues = {
  workspaceName: string;
  workspaceSlug: string;
  fullName: string;
  displayName: string;
};

function _validateWorkspaceSlug(value: string): ReactNode {
  const problem = getWorkspaceSlugFormatProblem(value);
  return problem ? <SlugFormatMessage problem={problem} /> : undefined;
}

type BuildWorkspaceFieldsParams = {
  slugCheck: WorkspaceSlugCheck;
  checkSlug: (value: string) => void;
  slugDescription: string;
  slugLabel: string;
  displayNameDescription: string;
};

function _buildWorkspaceFields(params: BuildWorkspaceFieldsParams) {
  return {
    workspaceName: {
      key: "workspaceName",
      type: "text",
      initialValue: "",
      required: true,
    },
    workspaceSlug: {
      key: "workspaceSlug",
      type: "text",
      description: params.slugDescription,
      initialValue: "",
      label: params.slugLabel,
      required: true,
      syncWhileUntouched: { syncFrom: "workspaceName", transform: slugify },
      onChange: params.checkSlug,
      debounceMs: SLUG_CHECK_DEBOUNCE_MS,
      validateFn: _validateWorkspaceSlug,
      ..._getSlugFieldStatusProps(params.slugCheck),
    },
    fullName: {
      key: "fullName",
      type: "text",
      initialValue: "",
      required: true,
    },
    displayName: {
      key: "displayName",
      type: "text",
      description: params.displayNameDescription,
      initialValue: "",
      required: true,
      syncWhileUntouched: { syncFrom: "fullName" },
    },
  } as const;
}

type CreateWorkspaceSubmitState = {
  isWorkspaceCreating: boolean;
  onFormSubmit: (values: CreateWorkspaceSubmitValues) => void;
};

/** True when the submitted slug is the one the availability check cleared. */
function _isSlugCleared(
  options: Readonly<{
    values: CreateWorkspaceSubmitValues;
    slugCheck: WorkspaceSlugCheck;
  }>,
): boolean {
  const { values, slugCheck } = options;
  return (
    slugCheck.status === "available" && values.workspaceSlug === slugCheck.slug
  );
}

function useCreateWorkspaceSubmit(
  options: Readonly<{
    onWorkspaceCreated: (() => void) | undefined;
    onSubmit: Props["onSubmit"];
    slugCheck: WorkspaceSlugCheck;
  }>,
): CreateWorkspaceSubmitState {
  const { onWorkspaceCreated, onSubmit, slugCheck } = options;
  const { t } = useLingui();
  const navigate = useNavigate();
  const [submittedOwner, setSubmittedOwner] = useState<OwnerInfo | undefined>();
  const [createWorkspace, isWorkspaceCreating] =
    WorkspaceClient.useCreateWorkspaceWithOwner({
      queryToInvalidate: [WorkspaceClient.getClientName()],
      onSuccess: (newWorkspace) => {
        notifySuccess(t`Workspace created successfully!`);
        onWorkspaceCreated?.();
        navigate(AppLinks.workspaceHome(newWorkspace.slug));
        if (onSubmit && submittedOwner) {
          onSubmit({
            workspaceName: newWorkspace.name,
            workspaceIdentifier: newWorkspace.slug,
            ...submittedOwner,
          });
        }
      },
    });

  return {
    isWorkspaceCreating,
    onFormSubmit: (values: CreateWorkspaceSubmitValues): void => {
      if (!_isSlugCleared({ values, slugCheck })) {
        return;
      }
      const { workspaceName, workspaceSlug, fullName, displayName } = values;
      createWorkspace({
        workspaceName,
        workspaceSlug,
        ownerName: fullName,
        ownerDisplayName: displayName,
      });
      setSubmittedOwner({ fullName, displayName });
    },
  };
}

/** Form for creating a new workspace and its initial owner profile. */
export function CreateWorkspaceForm({
  onSubmit,
  introText,
  onWorkspaceCreated,
}: Props): JSX.Element {
  const { t } = useLingui();
  const [slugCheck, checkSlug] = useWorkspaceSlugCheck();
  const { isWorkspaceCreating, onFormSubmit } = useCreateWorkspaceSubmit({
    onWorkspaceCreated,
    onSubmit,
    slugCheck,
  });
  const fields = _buildWorkspaceFields({
    slugCheck,
    checkSlug,
    slugDescription: t`This is the unique ID of your organization used in URLs.`,
    slugLabel: t`Workspace ID`,
    displayNameDescription: t`The name you want other team members to see.`,
  });

  return (
    <AvaForm
      fields={fields}
      formElements={[
        <Title order={4}>
          <Trans>About your workspace</Trans>
        </Title>,
        "workspaceName",
        "workspaceSlug",
        <Divider mt="xs" />,
        <Title order={4}>
          <Trans>About you</Trans>
        </Title>,
        "fullName",
        "displayName",
      ]}
      submitIsLoading={isWorkspaceCreating}
      submitIsDisabled={slugCheck.status !== "available"}
      onSubmit={onFormSubmit}
      introContent={introText}
    />
  );
}
