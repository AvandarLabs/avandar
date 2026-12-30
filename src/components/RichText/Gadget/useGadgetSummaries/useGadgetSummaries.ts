import { formatDate } from "@avandar/utils";
import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { vizTypeLabel } from "$/copy/vizTypeLabel";
import { DataPageClient } from "@/clients/dataPages/DataPageClient/DataPageClient";
import {
  countDataPageTiles,
  findDataPageTile,
} from "@/clients/dataPages/findDataPageTile/findDataPageTile";
import { DatasetClient } from "@/clients/datasets/DatasetClient/DatasetClient";
import { DatasetColumnClient } from "@/clients/datasets/DatasetColumnClient";
import { AvaMapClient } from "@/clients/maps/AvaMapClient/AvaMapClient";
import { ConceptAttributeClient } from "@/clients/ontology/ConceptAttributeClient";
import { ConceptClient } from "@/clients/ontology/ConceptClient";
import { IndividualClient } from "@/clients/ontology/IndividualClient";
import { AppLinks } from "@/config/AppLinks/AppLinks";
import { useDatasetSourceLabels } from "@/hooks/datasets/useDatasetSourceLabels";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { Gadget } from "$/models/gadgets/Gadget/Gadget";
import type { Concept } from "$/models/ontology/Concept/Concept";
import type { Individual } from "$/models/ontology/Individual/Individual";
import type { AvaVizConfig } from "$/models/vizs/AvaVizConfig/AvaVizConfig";
import type {
  GadgetFact,
  GadgetLinkTarget,
  GadgetSummary,
  GadgetSummaryOptions,
} from "@/components/RichText/Gadget/gadgetRegistry/gadgetRegistry";
import type { MessageDescriptor } from "@lingui/core";

const AUDIENCE_LABELS: Readonly<
  Record<DataPage.Visibility, MessageDescriptor>
> = {
  draft: msg`Draft`,
  workspace: msg`Workspace`,
  public: msg`Public`,
};

function _buildUpdatedFact(updatedAt: string): GadgetFact {
  return {
    label: msg`Updated`,
    value: formatDate(updatedAt, { format: "MMM D" }),
  };
}

function _buildDataPageLink(options: {
  workspaceSlug: string;
  dataPageId: string;
  tileId?: string;
}): GadgetLinkTarget {
  return {
    to: "/$workspaceSlug/dashboards/preview/$dataPageId",
    params: {
      workspaceSlug: options.workspaceSlug,
      dataPageId: options.dataPageId,
    },
    ...(options.tileId ? { search: { tile: options.tileId } } : {}),
  };
}

function _getChartFactsFromVizType(options: {
  vizType: AvaVizConfig.Type | undefined;
  pluginChartLabel: string;
}): GadgetFact[] {
  const { vizType, pluginChartLabel } = options;
  if (vizType === undefined) {
    return [];
  }
  // A plugin chart's title lives in its plugin's manifest, which loads
  // lazily, so a summary names every plugin chart the same way.
  return [
    {
      label: msg`Chart`,
      value: vizType === "plugin" ? pluginChartLabel : vizTypeLabel(vizType),
    },
  ];
}

/**
 * Whether a fetched gadget row belongs to the current workspace. A stored ref
 * can name any id, so a row another workspace owns must not render as if it
 * were here, under this workspace's slug.
 */
function _isInWorkspace({
  row,
  workspace,
}: {
  row: { workspaceId: string };
  workspace: { id: string };
}): boolean {
  return row.workspaceId === workspace.id;
}

/**
 * Summarizes a data page for a gadget chip or card: its tile count, who can
 * see it, and when it last changed. Opens in the data page preview.
 */
export function useDataPageSummary(
  ref: Gadget.Ref,
  { withFacts }: GadgetSummaryOptions,
): GadgetSummary {
  const { i18n } = useLingui();
  const workspace = useCurrentWorkspace();
  const [dataPage, isLoading] = DataPageClient.useGetById({
    id: ref.gadgetId as DataPage.Id,
  });
  if (isLoading) {
    return { status: "loading" };
  }
  if (!dataPage || !_isInWorkspace({ row: dataPage, workspace })) {
    return { status: "unavailable" };
  }
  return {
    status: "available",
    name: dataPage.name,
    facts: withFacts
      ? [
          {
            label: msg`Tiles`,
            value: String(countDataPageTiles(dataPage.config)),
          },
          {
            label: msg`Audience`,
            value: i18n._(AUDIENCE_LABELS[dataPage.visibility]),
          },
          _buildUpdatedFact(dataPage.updatedAt),
        ]
      : [],
    link: _buildDataPageLink({
      workspaceSlug: workspace.slug,
      dataPageId: dataPage.id,
    }),
  };
}

/**
 * Summarizes one tile of a data page for a gadget chip or card, named after
 * its prompt. Unavailable when the data page no longer holds the tile. Opens
 * the data page preview scrolled to the tile.
 */
export function useDataPageTileSummary(
  ref: Gadget.Ref,
  { withFacts }: GadgetSummaryOptions,
): GadgetSummary {
  const { t } = useLingui();
  const workspace = useCurrentWorkspace();
  const [dataPage, isLoading] = DataPageClient.useGetById({
    id: ref.gadgetId as DataPage.Id,
  });
  if (isLoading) {
    return { status: "loading" };
  }
  const tile =
    dataPage &&
    _isInWorkspace({ row: dataPage, workspace }) &&
    ref.subId !== null
      ? findDataPageTile(dataPage.config, ref.subId)
      : undefined;
  if (!dataPage || !tile) {
    return { status: "unavailable" };
  }
  return {
    status: "available",
    name: tile.prompt ?? t`Untitled chart`,
    facts: withFacts
      ? [
          { label: msg`Dashboard`, value: dataPage.name },
          ..._getChartFactsFromVizType({
            vizType: tile.vizType,
            pluginChartLabel: t`Plugin chart`,
          }),
          _buildUpdatedFact(dataPage.updatedAt),
        ]
      : [],
    link: _buildDataPageLink({
      workspaceSlug: workspace.slug,
      dataPageId: dataPage.id,
      tileId: tile.id,
    }),
  };
}

/**
 * Summarizes a dataset for a gadget chip or card: where it came from, how
 * many columns it has, and when it last changed. Opens in Data Sources.
 */
export function useDatasetSummary(
  ref: Gadget.Ref,
  { withFacts }: GadgetSummaryOptions,
): GadgetSummary {
  const workspace = useCurrentWorkspace();
  const sourceLabels = useDatasetSourceLabels();
  const [dataset, isLoadingDataset] = DatasetClient.useGetById({
    id: ref.gadgetId as Dataset.Id,
  });
  const [columnCount, isLoadingColumns] = DatasetColumnClient.useGetCount({
    where: { dataset_id: { eq: ref.gadgetId } },
    useQueryOptions: { enabled: withFacts },
  });
  if (isLoadingDataset || isLoadingColumns) {
    return { status: "loading" };
  }
  if (!dataset || !_isInWorkspace({ row: dataset, workspace })) {
    return { status: "unavailable" };
  }
  const appLink = AppLinks.dataManagerDatasetView({
    workspaceSlug: workspace.slug,
    datasetId: dataset.id,
    datasetName: dataset.name,
  });
  return {
    status: "available",
    name: dataset.name,
    facts: withFacts
      ? [
          { label: msg`Source`, value: sourceLabels[dataset.sourceType] },
          { label: msg`Columns`, value: String(columnCount ?? 0) },
          _buildUpdatedFact(dataset.updatedAt),
        ]
      : [],
    link: { to: appLink.to, params: appLink.params },
  };
}

/**
 * Summarizes a map for a gadget chip or card: its layer count and when it
 * last changed. Opens in the map editor.
 */
export function useMapSummary(
  ref: Gadget.Ref,
  { withFacts }: GadgetSummaryOptions,
): GadgetSummary {
  const workspace = useCurrentWorkspace();
  const [map, isLoading] = AvaMapClient.useGetById({
    id: ref.gadgetId as AvaMap.Id,
  });
  if (isLoading) {
    return { status: "loading" };
  }
  if (!map || !_isInWorkspace({ row: map, workspace })) {
    return { status: "unavailable" };
  }
  const appLink = AppLinks.mapEditor({
    workspaceSlug: workspace.slug,
    mapId: map.id,
  });
  return {
    status: "available",
    name: map.name,
    facts: withFacts
      ? [
          { label: msg`Layers`, value: String(map.config.layers.length) },
          _buildUpdatedFact(map.updatedAt),
        ]
      : [],
    link: { to: appLink.to, params: appLink.params },
  };
}

/**
 * Summarizes a case type for a gadget chip or card: how many cases and how
 * many fields it has. Opens the case type's list of cases.
 */
export function useConceptSummary(
  ref: Gadget.Ref,
  { withFacts }: GadgetSummaryOptions,
): GadgetSummary {
  const workspace = useCurrentWorkspace();
  const [concept, isLoadingConcept] = ConceptClient.useGetById({
    id: ref.gadgetId as Concept.Id,
  });
  const [recordCount, isLoadingRecords] = IndividualClient.useGetCount({
    where: { concept_id: { eq: ref.gadgetId } },
    useQueryOptions: { enabled: withFacts },
  });
  const [fieldCount, isLoadingFields] = ConceptAttributeClient.useGetCount({
    where: { concept_id: { eq: ref.gadgetId } },
    useQueryOptions: { enabled: withFacts },
  });
  if (isLoadingConcept || isLoadingRecords || isLoadingFields) {
    return { status: "loading" };
  }
  if (!concept || !_isInWorkspace({ row: concept, workspace })) {
    return { status: "unavailable" };
  }
  const appLink = AppLinks.individualManagerHome({
    workspaceSlug: workspace.slug,
    conceptId: concept.id,
    conceptName: concept.name,
  });
  return {
    status: "available",
    name: concept.name,
    facts: withFacts
      ? [
          { label: msg`Records`, value: String(recordCount ?? 0) },
          { label: msg`Fields`, value: String(fieldCount ?? 0) },
        ]
      : [],
    link: { to: appLink.to, params: appLink.params },
  };
}

/**
 * Summarizes a case for a gadget chip or card: its case type and when it
 * last changed. Opens the case's page.
 */
export function useIndividualSummary(
  ref: Gadget.Ref,
  { withFacts }: GadgetSummaryOptions,
): GadgetSummary {
  const workspace = useCurrentWorkspace();
  const [individual, isLoadingIndividual] = IndividualClient.useGetById({
    id: ref.gadgetId as Individual.Id,
  });
  const [concept, isLoadingConcept] = ConceptClient.useGetById({
    id: individual?.conceptId,
    useQueryOptions: { enabled: withFacts && individual !== undefined },
  });
  if (isLoadingIndividual || isLoadingConcept) {
    return { status: "loading" };
  }
  if (!individual || !_isInWorkspace({ row: individual, workspace })) {
    return { status: "unavailable" };
  }
  const appLink = AppLinks.individualManagerIndividualView({
    workspaceSlug: workspace.slug,
    conceptId: individual.conceptId,
    individualId: individual.id,
    individualName: individual.name,
  });
  return {
    status: "available",
    name: individual.name,
    facts: withFacts
      ? [
          ...(concept ? [{ label: msg`Case type`, value: concept.name }] : []),
          _buildUpdatedFact(individual.updatedAt),
        ]
      : [],
    link: { to: appLink.to, params: appLink.params },
  };
}
