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
import type { DataPageRow } from "../makeDataPageRows/makeDataPageRows";
import type { Dispatch, SetStateAction } from "react";

type ChangeTypeAction = {
  displayedTypes: ReadonlyMap<DataPage.Id, DataPageType>;
  pendingTypes: ReadonlyMap<DataPage.Id, DataPageType>;
  changeType: (dataPage: DataPage.T, pageType: DataPageType) => void;
};

type ConfirmedType = { pageType: DataPageType; updatedAt: string };

function _hasObservedConfirmation({
  dataPage,
  confirmed,
}: Readonly<{ dataPage: DataPage.T; confirmed: ConfirmedType }>): boolean {
  // PostgreSQL can distinguish edits within the same JavaScript millisecond.
  const fraction = (timestamp: string): number => {
    return Number(`0.${timestamp.match(/\.(\d+)/)?.[1] ?? ""}`);
  };
  const milliseconds =
    Date.parse(dataPage.updatedAt) - Date.parse(confirmed.updatedAt);
  const difference =
    milliseconds === 0
      ? fraction(dataPage.updatedAt) - fraction(confirmed.updatedAt)
      : milliseconds;
  return (
    difference > 0 ||
    (difference === 0 && dataPage.pageType === confirmed.pageType)
  );
}

function _getDisplayedTypes({
  rows,
  confirmedTypes,
  pendingTypes,
  setConfirmedTypes,
}: Readonly<{
  rows: readonly DataPageRow[];
  confirmedTypes: ReadonlyMap<DataPage.Id, ConfirmedType>;
  pendingTypes: ReadonlyMap<DataPage.Id, DataPageType>;
  setConfirmedTypes: (types: ReadonlyMap<DataPage.Id, ConfirmedType>) => void;
}>): ReadonlyMap<DataPage.Id, DataPageType> {
  const unobservedTypes = new Map(confirmedTypes);
  rows.forEach(({ dataPage }) => {
    const confirmed = confirmedTypes.get(dataPage.id);
    if (confirmed && _hasObservedConfirmation({ dataPage, confirmed })) {
      unobservedTypes.delete(dataPage.id);
    }
  });
  if (unobservedTypes.size !== confirmedTypes.size) {
    setConfirmedTypes(unobservedTypes);
  }
  const displayedTypes = new Map(pendingTypes);
  unobservedTypes.forEach((confirmed, dataPageId) => {
    if (!displayedTypes.has(dataPageId)) {
      displayedTypes.set(dataPageId, confirmed.pageType);
    }
  });
  return displayedTypes;
}

function useSavePageType({
  onTypeChanged,
  setConfirmedTypes,
  finishChange,
}: Readonly<{
  onTypeChanged: (pageType: DataPageType) => void;
  setConfirmedTypes: Dispatch<
    SetStateAction<ReadonlyMap<DataPage.Id, ConfirmedType>>
  >;
  finishChange: (dataPageId: DataPage.Id) => void;
}>) {
  const { t } = useLingui();
  const queryClient = useQueryClient();
  const [mutate] = useMutation({
    mutationFn: changeDataPageType,
    onSuccess: (result, { dataPageId, pageType }) => {
      if (result.status === "publishing") {
        notifyError(
          t`This page is being published. Try again when that is done.`,
        );
      } else {
        const confirmed = { pageType, updatedAt: result.updatedAt };
        setConfirmedTypes((previous) => {
          return new Map(previous).set(dataPageId, confirmed);
        });
        onTypeChanged(pageType);
      }
      finishChange(dataPageId);
      void queryClient
        .invalidateQueries({
          queryKey: DataPageClient.QueryKeys.getAll(),
        })
        .catch((error: unknown) => {
          Logger.error(error, { devMsg: "Could not refresh the page list" });
        });
    },
    onError: (error, { dataPageId }) => {
      finishChange(dataPageId);
      Logger.error(error, { devMsg: "Could not change the page type" });
      notifyError(t`We couldn't change the page type. Try again.`);
    },
  });
  return mutate;
}

function usePendingTypes() {
  const pendingIds = useRef(new Set<DataPage.Id>());
  const [pendingTypes, setPendingTypes] = useState<
    ReadonlyMap<DataPage.Id, DataPageType>
  >(() => {
    return new Map();
  });
  const finishChange = (dataPageId: DataPage.Id): void => {
    pendingIds.current.delete(dataPageId);
    setPendingTypes((previous) => {
      const remainingTypes = new Map(previous);
      remainingTypes.delete(dataPageId);
      return remainingTypes;
    });
  };
  return { pendingIds, pendingTypes, setPendingTypes, finishChange };
}

/**
 * Keeps a selected type visible until the saved row arrives, for example
 * when someone changes the type from a filtered page list.
 */
export function useChangeDataPageTypeAction(
  options: Readonly<{
    rows: readonly DataPageRow[];
    onTypeChanged: (pageType: DataPageType) => void;
  }>,
): ChangeTypeAction {
  const { rows, onTypeChanged } = options;
  const { pendingIds, pendingTypes, setPendingTypes, finishChange } =
    usePendingTypes();
  const [confirmedTypes, setConfirmedTypes] = useState<
    ReadonlyMap<DataPage.Id, ConfirmedType>
  >(() => {
    return new Map();
  });
  const displayedTypes = _getDisplayedTypes({
    rows,
    confirmedTypes,
    pendingTypes,
    setConfirmedTypes,
  });

  const mutate = useSavePageType({
    onTypeChanged,
    setConfirmedTypes,
    finishChange,
  });

  return {
    displayedTypes,
    pendingTypes,
    changeType: (dataPage, pageType) => {
      const dataPageId = dataPage.id;
      const currentType = displayedTypes.get(dataPageId) ?? dataPage.pageType;
      if (pendingIds.current.has(dataPageId) || pageType === currentType) {
        return;
      }
      pendingIds.current.add(dataPageId);
      setPendingTypes((previous) => {
        return new Map(previous).set(dataPageId, pageType);
      });
      mutate({ dataPageId, pageType });
    },
  };
}
