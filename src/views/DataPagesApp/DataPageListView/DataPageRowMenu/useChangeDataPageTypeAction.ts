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
  pendingTypes: ReadonlyMap<DataPage.Id, DataPageType>;
  changeType: (dataPage: DataPage.T, pageType: DataPageType) => void;
};

/** Gives DataPageTable the selected types to show while its rows are saved. */
export function useChangeDataPageTypeAction(
  options: Readonly<{
    onTypeChanged: (pageType: DataPageType) => void;
  }>,
): ChangeTypeAction {
  const { onTypeChanged } = options;
  const { t } = useLingui();
  const queryClient = useQueryClient();
  const pendingIds = useRef(new Set<DataPage.Id>());
  const [pendingTypes, setPendingTypes] = useState<
    ReadonlyMap<DataPage.Id, DataPageType>
  >(() => new Map());
  const [mutate] = useMutation({
    mutationFn: changeDataPageType,
    onError: (error) => {
      Logger.error(error, { devMsg: "Could not change the page type" });
      notifyError(t`We couldn't change the page type. Try again.`);
    },
  });

  return {
    pendingTypes,
    changeType: (dataPage, pageType) => {
      const dataPageId = dataPage.id;
      if (pendingIds.current.has(dataPageId) || pageType === dataPage.pageType) {
        return;
      }
      pendingIds.current.add(dataPageId);
      setPendingTypes((previous) => new Map(previous).set(dataPageId, pageType));
      void mutate
        .async({ dataPageId, pageType })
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
          pendingIds.current.delete(dataPageId);
          setPendingTypes((previous) => {
            const next = new Map(previous);
            next.delete(dataPageId);
            return next;
          });
        });
    },
  };
}
