import { addCatalogFilterValue } from "@/views/DataManagerApp/DataImportView/DataCatalogView/catalogListingFilters/catalogListingFilters";
import { useAddCatalogListing } from "@/views/DataManagerApp/DataImportView/DataCatalogView/useAddCatalogListing/useAddCatalogListing";
import type { DataCatalogListing } from "$/models/data-catalog-listings/DataCatalogListing/DataCatalogListing";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { CatalogListingFilters } from "@/views/DataManagerApp/DataImportView/DataCatalogView/catalogListingFilters/catalogListingFilters";
import type { DataCatalogListingDetail } from "@/views/DataManagerApp/DataImportView/DataCatalogView/DataCatalogListingDetail/DataCatalogListingDetail";
import type { SelectedCatalogListingState } from "@/views/DataManagerApp/DataImportView/DataCatalogView/useSelectedCatalogListing";
import type { ComponentProps } from "react";

type UseCatalogDetailPropsInput = {
  selected: SelectedCatalogListingState;
  filters: CatalogListingFilters;
  changeFilters: (nextFilters: CatalogListingFilters) => void;
  setIsDetailExpanded: (isExpanded: boolean) => void;
  isAddAllowed: boolean;
  onSaveSuccess?: (dataset: Dataset.T) => void;
};

type DetailProps = ComponentProps<typeof DataCatalogListingDetail>;

function _createAddListingHandler(options: {
  selectedListing: DataCatalogListing.T | undefined;
  addListing: (listing: DataCatalogListing.T) => Promise<Dataset.T | undefined>;
  onSaveSuccess?: (dataset: Dataset.T) => void;
}): () => void {
  const onAdd = async (): Promise<void> => {
    const { selectedListing } = options;
    // An invalid or unsupported listing's button is only styled disabled,
    // so it still clicks.
    if (
      !selectedListing ||
      selectedListing.isInvalid ||
      !selectedListing.isWorkspaceLoadable
    ) {
      return;
    }
    const dataset = await options.addListing(selectedListing);
    if (dataset !== undefined) {
      options.onSaveSuccess?.(dataset);
    }
  };
  return () => {
    void onAdd();
  };
}

/** Builds the shared detail props for both the pane and expanded modal. */
export function useCatalogDetailProps(
  input: UseCatalogDetailPropsInput,
): DetailProps {
  const { selected, filters, changeFilters, setIsDetailExpanded } = input;
  const adder = useAddCatalogListing();
  const { selectedListing } = selected;
  const { addingListingIds, waitingToAddListingId } = adder;

  return {
    listing: selectedListing,
    drive: selected.selectedListingDrive,
    columns: selected.catalogListingColumns,
    columnTypeState: selected.columnTypeState,
    isAddAllowed: input.isAddAllowed,
    isAdding:
      selectedListing !== undefined && addingListingIds.has(selectedListing.id),
    isWaitingForColumnTypes:
      waitingToAddListingId !== undefined &&
      waitingToAddListingId === selectedListing?.id,
    isLoadingColumnMetadata: selected.isLoadingCatalogColumns,
    preview: selected.selectedListingPreview,
    onAddToWorkspace: _createAddListingHandler({
      selectedListing,
      addListing: adder.addListing,
      onSaveSuccess: input.onSaveSuccess,
    }),
    onBack: () => {
      selected.setSelectedId(undefined);
    },
    onSelectTopic: (domain: string) => {
      setIsDetailExpanded(false);
      changeFilters(addCatalogFilterValue(filters, "domains", domain));
    },
    onAddKeyword: (tag: string) => {
      setIsDetailExpanded(false);
      changeFilters(addCatalogFilterValue(filters, "tags", tag));
    },
    companions: selected.selectedListingCompanions,
    addingListingIds,
    onSelectListing: selected.openRecommendation,
    onAddCompanion: adder.addCompanion,
  };
}
