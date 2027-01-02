import { EditableDisplayText } from "@avandar/ui";
import { useLingui } from "@lingui/react/macro";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { webSaveErrorMessage } from "$/copy/webSaveErrorMessage";
import { DataDictionaryClient } from "@/clients/dataDictionaries/DataDictionaryClient/DataDictionaryClient";
import { isRefusedWebSaveError } from "@/utils/isRefusedWebSaveError/isRefusedWebSaveError";
import { Logger } from "@/utils/Logger";
import { notifyError } from "@/utils/notifications/notify";
import type { DataDictionary } from "$/models/dataDictionaries/DataDictionary/DataDictionary";
import type { ReactNode } from "react";

type Props = {
  dictionary: DataDictionary.T;
};

/** Saves a new name, and gives the page that name for its next save. */
function useRenameDictionary(): ReturnType<
  typeof DataDictionaryClient.useUpdate
> {
  const { t } = useLingui();
  const queryClient = useQueryClient();
  return DataDictionaryClient.useUpdate({
    queryToInvalidate: DataDictionaryClient.QueryKeys.getAll(),
    onSuccess: (savedDictionary) => {
      // Only the name. The page does not reload the entries and code lists, so
      // its record keeps the version whose contents it shows.
      queryClient.setQueryData<DataDictionary.T>(
        DataDictionaryClient.QueryKeys.getById({ id: savedDictionary.id }),
        (shown) => {
          return shown && { ...shown, name: savedDictionary.name };
        },
      );
    },
    onError: (error) => {
      Logger.error(error, { devMsg: "Renaming a dictionary failed" });
      notifyError(
        isRefusedWebSaveError(error)
          ? {
              title: t`The name was not saved`,
              message: webSaveErrorMessage(error.reason),
            }
          : t`The name could not be saved. Please try again or reach out to support.`,
      );
    },
  });
}

/**
 * The dictionary's name as inline-editable text. A rename saves on its own,
 * outside the contents draft, because it is a field of the dictionary row
 * and not of its entries or code lists.
 */
export function DataDictionaryNameField({
  dictionary,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const [name, setName] = useState(dictionary.name);
  useEffect(() => {
    setName(dictionary.name);
  }, [dictionary.name]);
  const [updateDictionary, isUpdating] = useRenameDictionary();

  return (
    <EditableDisplayText
      name={t`dictionary name`}
      value={name}
      onChange={setName}
      onSave={(newName, previousName) => {
        updateDictionary(
          { from: dictionary, data: { name: newName.trim() } },
          {
            onError: () => {
              setName(previousName);
            },
          },
        );
      }}
      isSaving={isUpdating}
      isSaveDisabled={name.trim().length === 0}
      minRows={1}
      maxRows={2}
      emptyDisplayText={t`Untitled dictionary`}
      fz="inherit"
      fw="inherit"
    />
  );
}
