import { useLingui } from "@lingui/react/macro";
import { Popover, Stack, Text } from "@mantine/core";
import { useId } from "react";
import { AddressSearchCooldownProvider } from "@/views/GisApp/shell/MapToolCluster/PlaceMapTool/AddressSearchField/AddressSearchCooldownProvider";
import css from "@/views/GisApp/shell/MapToolCluster/PlaceMapTool/PlaceMapTool.module.css";
import { PlaceMapToolTrigger } from "@/views/GisApp/shell/MapToolCluster/PlaceMapTool/PlaceMapToolTrigger";
import { PlaceToolSteps } from "@/views/GisApp/shell/MapToolCluster/PlaceMapTool/PlaceToolSteps";
import type { PlaceToolController } from "@/views/GisApp/places/PlaceTool.types";
import type { ReactNode } from "react";

type Props = { controller: PlaceToolController };

/**
 * "Add a place": writes a point into a places dataset by map click, typed
 * coordinates, or address search. The popover hides while a map click is
 * awaited and reopens on the clicked point.
 */
export function PlaceMapTool({ controller }: Props): ReactNode {
  const { t } = useLingui();
  const label = t`Add a place`;
  const titleId = useId();
  const draft = controller.state.draft;
  const isOpen = draft !== undefined && !controller.isArmed;
  return (
    <AddressSearchCooldownProvider
      key={controller.searchScopeKey}
      scopeKey={controller.searchScopeKey}
    >
      <Popover
        opened={isOpen}
        onDismiss={controller.state.close}
        position="top"
        width={320}
        middlewares={{ size: { padding: 5 } }}
        classNames={{ dropdown: css.placeMapToolDropdown }}
        withArrow
        shadow="md"
        withinPortal
        transitionProps={{ duration: 0 }}
      >
        <Popover.Target>
          <PlaceMapToolTrigger
            label={label}
            isOpen={isOpen}
            isArmed={controller.isArmed}
            onClick={
              isOpen ? controller.state.close : controller.state.startNew
            }
          />
        </Popover.Target>
        <Popover.Dropdown p="sm" aria-labelledby={titleId}>
          <Stack gap="xs" className={css.placeMapToolScrollBody}>
            <Text id={titleId} size="sm" fw={600}>
              {draft?.placeId ? t`Edit place` : label}
            </Text>
            <PlaceToolSteps controller={controller} />
          </Stack>
        </Popover.Dropdown>
      </Popover>
    </AddressSearchCooldownProvider>
  );
}
