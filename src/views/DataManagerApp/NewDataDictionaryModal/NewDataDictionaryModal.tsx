import { Model } from "@avandar/models";
import { useLingui } from "@lingui/react/macro";
import { Modal } from "@mantine/core";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { DataDictionaryClient } from "@/clients/dataDictionaries/DataDictionaryClient/DataDictionaryClient";
import { AppLinks } from "@/config/AppLinks/AppLinks";
import { useCurrentUserProfile } from "@/hooks/users/useCurrentUserProfile";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { useIsOnline } from "@/lib/hooks/browser/useIsOnline/useIsOnline";
import { notifyError } from "@/utils/notifications/notify";
import { NewDataDictionaryForm } from "@/views/DataManagerApp/NewDataDictionaryModal/NewDataDictionaryForm";
import type { ReactNode } from "react";

type Props = {
  opened: boolean;
  onClose: () => void;
};

function useInsertEmptyDictionary(
  onCreated: () => void,
): ReturnType<typeof DataDictionaryClient.useInsert> {
  const { t } = useLingui();
  const navigate = useNavigate();
  const workspace = useCurrentWorkspace();
  return DataDictionaryClient.useInsert({
    queryToInvalidate: DataDictionaryClient.QueryKeys.getAll(),
    onSuccess: (dictionary) => {
      onCreated();
      const link = AppLinks.dataManagerDictionaryView({
        workspaceSlug: workspace.slug,
        dictionaryId: dictionary.id,
        dictionaryName: dictionary.name,
      });
      navigate({ to: link.to, params: link.params });
    },
    onError: () => {
      notifyError(
        t`The dictionary could not be created. Please try again or reach out to support.`,
      );
    },
  });
}

function useCreateEmptyDictionary(onCreated: () => void): {
  isInserting: boolean;
  hasUserProfile: boolean;
  createDictionary: (options: { name: string; description: string }) => void;
} {
  const workspace = useCurrentWorkspace();
  const [userProfile] = useCurrentUserProfile();
  const isOnline = useIsOnline();
  const [insertDictionary, isInserting] = useInsertEmptyDictionary(onCreated);

  const createDictionary = (options: {
    name: string;
    description: string;
  }): void => {
    const trimmedName = options.name.trim();
    if (!isOnline || !userProfile || trimmedName === "") {
      return;
    }
    insertDictionary({
      data: Model.make("DataDictionary", {
        workspaceId: workspace.id,
        ownerId: userProfile.userId,
        ownerProfileId: userProfile.profileId,
        name: trimmedName,
        description: options.description.trim() || undefined,
      }),
    });
  };

  return {
    isInserting,
    hasUserProfile: Boolean(userProfile),
    createDictionary,
  };
}

/**
 * Names a new, empty dictionary, creates it, and opens it. A modal because
 * creating needs only a name before the dictionary has a page of its own.
 */
export function NewDataDictionaryModal({
  opened,
  onClose,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const onModalClose = (): void => {
    setName("");
    setDescription("");
    onClose();
  };
  const { isInserting, hasUserProfile, createDictionary } =
    useCreateEmptyDictionary(onModalClose);

  const onFormSubmit = (): void => {
    createDictionary({ name, description });
  };

  return (
    <Modal opened={opened} onClose={onModalClose} title={t`New dictionary`}>
      <NewDataDictionaryForm
        name={name}
        description={description}
        isInserting={isInserting}
        isSubmitDisabled={name.trim() === "" || !hasUserProfile}
        onNameChange={setName}
        onDescriptionChange={setDescription}
        onCancel={onModalClose}
        onSubmit={onFormSubmit}
      />
    </Modal>
  );
}
