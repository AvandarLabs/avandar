import { useMutation } from "@avandar/query-hooks";
import { useLingui } from "@lingui/react/macro";
import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { changeDataPageType } from "@/clients/dataPages/changeDataPageType/changeDataPageType";
import { DataPageClient } from "@/clients/dataPages/DataPageClient/DataPageClient";
import { Logger } from "@/utils/Logger";
import { notifyError } from "@/utils/notifications/notify";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { DataPageType } from "$/models/DataPage/DataPageType/DataPageType";

type ChangeTypeAction = {
  pageType: DataPageType;
  isChanging: boolean;
  changeType: (pageType: DataPageType) => void;
};

/** Lets DataPageTableRow show its selected type while the change is saved. */
export function useChangeDataPageTypeAction(
  options: Readonly<{
    dataPage: DataPage.T;
    onTypeChanged: (pageType: DataPageType) => void;
  }>,
): ChangeTypeAction {
  const { dataPage, onTypeChanged } = options;
  const { t } = useLingui();
  const queryClient = useQueryClient();
  const pending = useRef(false);
  const [chosenType, setChosenType] = useState<DataPageType>();
  const [mutate] = useMutation({
    mutationFn: changeDataPageType,
    onError: (error) => {
      Logger.error(error, { devMsg: "Could not change the page type" });
      notifyError(t`We couldn't change the page type. Try again.`);
    },
  });

  return {
    pageType: chosenType ?? dataPage.pageType,
    isChanging: chosenType !== undefined,
    changeType: (pageType) => {
      if (pending.current || pageType === dataPage.pageType) {
        return;
      }
      pending.current = true;
      setChosenType(pageType);
      void mutate
        .async({ dataPageId: dataPage.id, pageType })
        .then(
          async ({ status }) => {
            if (status === "publishing") {
              notifyError(
                t`This page is being published. Try again when that is done.`,
              );
            } else {
              onTypeChanged(pageType);
            }
            await queryClient.invalidateQueries({
              queryKey: DataPageClient.QueryKeys.getAll(),
            });
          },
          () => {
            // The mutation reports a failed update.
          },
        )
        .finally(() => {
          pending.current = false;
          setChosenType(undefined);
        });
    },
  };
}
