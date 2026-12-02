import { Modal } from "@avandar/ui";
import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Group, Stack } from "@mantine/core";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { AppLinks } from "@/config/AppLinks/AppLinks";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { ApplyToDatasetSelect } from "@/views/DataManagerApp/DataDictionaryView/ApplyToDatasetButton/ApplyToDatasetSelect";
import type { DataDictionary } from "$/models/dataDictionaries/DataDictionary/DataDictionary";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { ReactNode } from "react";

type Props = {
  dictionary: DataDictionary.T;
  isOpen: boolean;
  onClose: () => void;
};

/** Opens the apply flow for a dataset with only one dictionary in use. */
function useOpenApplyFlow(
  dictionaryId: DataDictionary.Id,
): (datasetId: Dataset.Id) => void {
  const navigate = useNavigate();
  const workspace = useCurrentWorkspace();
  return (datasetId) => {
    const link = AppLinks.dataManagerApplyDictionaries({
      workspaceSlug: workspace.slug,
      datasetId,
    });
    navigate({
      to: link.to,
      params: link.params,
      search: { dictionaryId },
    });
  };
}

/**
 * Picks the dataset to apply a dictionary to, then opens the apply flow for
 * it with only that dictionary in use.
 */
export function ApplyToDatasetModal({
  dictionary,
  isOpen,
  onClose,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const openApplyFlow = useOpenApplyFlow(dictionary.id);
  const [datasetId, setDatasetId] = useState<Dataset.Id | undefined>(undefined);
  const dictionaryName = dictionary.name;
  return (
    <Modal
      opened={isOpen}
      onClose={onClose}
      title={t`Apply ${dictionaryName} to a dataset`}
    >
      <Stack gap="md">
        <ApplyToDatasetSelect
          isOpen={isOpen}
          datasetId={datasetId}
          onChange={setDatasetId}
        />
        <Group justify="flex-end" gap="sm">
          <Button variant="default" onClick={onClose}>
            <Trans>Cancel</Trans>
          </Button>
          <Button
            disabled={!datasetId}
            onClick={() => {
              if (datasetId) {
                openApplyFlow(datasetId);
              }
            }}
          >
            <Trans>Continue</Trans>
          </Button>
        </Group>
      </Stack>
    </Modal>
  );
}
