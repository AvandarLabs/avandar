import { useLingui } from "@lingui/react/macro";
import { Button, Stack } from "@mantine/core";
import { IconArrowLeft } from "@tabler/icons-react";
import { FeatureAction } from "@/views/GisApp/panels/FeatureInspector/FeatureAction";
import { FeatureFields } from "@/views/GisApp/panels/FeatureInspector/FeatureFields";
import css from "@/views/GisApp/panels/FeatureInspector/FeatureInspector.module.css";
import { PlaceFeatureActions } from "@/views/GisApp/panels/FeatureInspector/PlaceFeatureActions/PlaceFeatureActions";
import type { MapLayer } from "$/models/AvaMap/MapLayer/MapLayer";
import type {
  PlaceFeatureActionHandlers,
  PlaceFeatureTarget,
} from "@/views/GisApp/places/PlaceTool.types";
import type { ReactNode } from "react";

type Props = {
  showBackToTable: boolean;
  onBackToTable: () => void;
  onBackToList: (() => void) | undefined;
  visibleProperties: Record<string, unknown>;
  properties: Record<string, unknown>;
  action: MapLayer.Popup["action"];
  placeTarget: PlaceFeatureTarget | undefined;
  placeActions: PlaceFeatureActionHandlers | undefined;
};

/** Single-feature details, back navigation, popup action, and place actions. */
export function FeatureInspectorSingleView(props: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  return (
    <Stack className={css.featureInspectorBody} gap="sm">
      {props.showBackToTable ? (
        <Button
          variant="subtle"
          size="xs"
          leftSection={<IconArrowLeft size={14} />}
          onClick={props.onBackToTable}
          className={css.featureInspectorBackButton}
        >
          {t`Back to results`}
        </Button>
      ) : null}
      {props.onBackToList && !props.showBackToTable ? (
        <Button
          variant="subtle"
          size="xs"
          leftSection={<IconArrowLeft size={14} aria-hidden />}
          onClick={props.onBackToList}
          className={css.featureInspectorBackButton}
        >
          {t`Back to the feature list`}
        </Button>
      ) : null}
      <FeatureFields properties={props.visibleProperties} />
      <FeatureAction action={props.action} properties={props.properties} />
      {props.placeTarget && props.placeActions ? (
        <PlaceFeatureActions
          target={props.placeTarget}
          handlers={props.placeActions}
        />
      ) : null}
    </Stack>
  );
}
