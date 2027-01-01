import { isDefined, where } from "@avandar/utils";
import { DataDictionaryCodeListClient } from "@/clients/dataDictionaries/DataDictionaryCodeListClient";
import { AvaQueryClient } from "@/config/AvaQueryClient";
import {
  fetchCatalogRows,
  readWorkspaceDictionaryRows,
} from "./catalogRowReadHelpers";
import type { DataDictionaryCodeList } from "$/models/dataDictionaries/DataDictionaryCodeList/DataDictionaryCodeList";
import type { DictionaryBinding } from "$/models/dataDictionaries/DictionaryBinding/DictionaryBinding";
import type { WorkspaceDictionaryScope } from "./catalogRowReadHelpers";

function _getUnpinnedCodeListIds(
  bindings: readonly DictionaryBinding.T[],
): DataDictionaryCodeList.Id[] {
  return [
    ...new Set(
      bindings
        .filter((binding) => {
          return binding.pinnedPairs === undefined;
        })
        .map((binding) => {
          return binding.codeListId;
        })
        .filter(isDefined),
    ),
  ];
}

/** The live code lists the unpinned bindings translate through. */
export async function readLiveCodeLists(
  options: Readonly<{
    bindings: readonly DictionaryBinding.T[];
    scope: WorkspaceDictionaryScope | undefined;
  }>,
): Promise<DataDictionaryCodeList.T[]> {
  const { bindings, scope } = options;
  const codeListIds = _getUnpinnedCodeListIds(bindings);
  if (codeListIds.length === 0) {
    return [];
  }
  const params = where("id", "in", codeListIds);
  if (scope) {
    return await readWorkspaceDictionaryRows<
      DataDictionaryCodeList.T,
      DataDictionaryCodeList.Id
    >({
      scope,
      ids: codeListIds,
      getId: (codeList) => {
        return codeList.id;
      },
      getQueryKey: (ids) => {
        return DataDictionaryCodeListClient.QueryKeys.getAll(
          where("id", "in", ids),
        );
      },
      read: () => {
        return DataDictionaryCodeListClient.getAll(params);
      },
      emptySubsetIsComplete: false,
    });
  }
  return await fetchCatalogRows({
    queryKey: DataDictionaryCodeListClient.QueryKeys.getAll(params),
    fetch: () => {
      return DataDictionaryCodeListClient.withCache(AvaQueryClient)
        .withFetchQuery()
        .getAll(params);
    },
  });
}
