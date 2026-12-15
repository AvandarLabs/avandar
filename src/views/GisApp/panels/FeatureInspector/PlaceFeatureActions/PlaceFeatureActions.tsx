import { useLingui } from "@lingui/react/macro";
import { Button, Group, Text } from "@mantine/core";
import { modals } from "@mantine/modals";
import type {
  PlaceFeatureActionHandlers,
  PlaceFeatureTarget,
} from "@/views/GisApp/places/PlaceTool.types";
import type { ReactNode } from "react";

type Props = {
  target: PlaceFeatureTarget;
  handlers: PlaceFeatureActionHandlers;
};

type OpenDeletePlaceConfirmModalOptions = {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
};

function _openDeletePlaceConfirmModal(
  options: Readonly<OpenDeletePlaceConfirmModalOptions>,
): void {
  modals.openConfirmModal({
    title: options.title,
    children: <Text size="sm">{options.message}</Text>,
    labels: { confirm: options.confirmLabel, cancel: options.cancelLabel },
    confirmProps: { color: "danger" },
    onConfirm: options.onConfirm,
  });
}

/**
 * Edit, Move, and Delete for a place clicked on the map. Every action
 * rewrites the place's dataset, so it changes every map and chart using it.
 */
export function PlaceFeatureActions({
  target,
  handlers,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const onDeleteClick = (): void => {
    _openDeletePlaceConfirmModal({
      title: t`Delete this place?`,
      message: t`The place is removed from its dataset, so it disappears from every map and chart that uses it.`,
      confirmLabel: t`Delete`,
      cancelLabel: t`Cancel`,
      onConfirm: () => {
        handlers.onDelete(target);
      },
    });
  };
  return (
    <Group gap="xs">
      <Button
        size="xs"
        variant="default"
        onClick={() => {
          handlers.onEdit(target);
        }}
      >
        {t`Edit place`}
      </Button>
      <Button
        size="xs"
        variant="default"
        onClick={() => {
          handlers.onMove(target);
        }}
      >
        {t`Move place`}
      </Button>
      <Button size="xs" variant="subtle" color="danger" onClick={onDeleteClick}>
        {t`Delete place`}
      </Button>
    </Group>
  );
}
