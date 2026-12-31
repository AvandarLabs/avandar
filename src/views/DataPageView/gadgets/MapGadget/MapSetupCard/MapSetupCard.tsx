import { Link } from "@avandar/ui";
import { where } from "@avandar/utils";
import { Trans } from "@lingui/react/macro";
import { Stack, Text } from "@mantine/core";
import { useId } from "react";
import { AvaMapClient } from "@/clients/maps/AvaMapClient/AvaMapClient";
import { AppLinks } from "@/config/AppLinks/AppLinks";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import css from "../../GadgetSetup/GadgetSetup.module.css";
import { MapSetupChoices } from "../MapSetupChoices";
import type { MapGadgetSettings } from "$/models/DataPage/gadgets/MapGadgetDescriptor/MapGadgetDescriptor";
import type { ReactNode } from "react";

/**
 * Offers saved maps when a map block has not been configured, or a way to make
 * one when the workspace has none.
 */
export function MapSetupCard({
  settings = { view: { type: "saved" }, showLegend: true, isInteractive: true },
  onChange,
  onAdded,
}: Readonly<{
  settings?: MapGadgetSettings;
  onChange: (nextSettings: MapGadgetSettings) => void;
  onAdded?: (announcement: string) => void;
}>): ReactNode {
  const headingId = useId();
  const workspace = useCurrentWorkspace();
  const [maps] = AvaMapClient.useGetAll(
    where("workspace_id", "eq", workspace.id),
  );
  const mapsLink = AppLinks.map(workspace.slug);
  return (
    <Stack className={css.card} gap="sm" p="md">
      <Text id={headingId} fw={600}>
        <Trans>Which map?</Trans>
      </Text>
      <Stack role="group" aria-labelledby={headingId} gap="sm">
        {maps?.length === 0 ? (
          <>
            <Text size="sm">
              <Trans>You don't have any maps yet.</Trans>
            </Text>
            <Link to={mapsLink.to} params={mapsLink.params}>
              <Trans>Make a map</Trans>
            </Link>
          </>
        ) : (
          <MapSetupChoices
            {...{ settings, onChange, onAdded }}
            maps={maps ?? []}
          />
        )}
      </Stack>
    </Stack>
  );
}
