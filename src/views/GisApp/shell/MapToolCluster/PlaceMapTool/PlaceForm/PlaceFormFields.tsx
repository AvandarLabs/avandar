import { useLingui } from "@lingui/react/macro";
import { Group, Textarea, TextInput } from "@mantine/core";
import { GeoapifyAttribution } from "@/views/GisApp/shell/MapToolCluster/PlaceMapTool/GeoapifyAttribution";
import { OpenStreetMapAttribution } from "@/views/GisApp/shell/MapToolCluster/PlaceMapTool/OpenStreetMapAttribution";
import type { PlaceDraftValues } from "@/views/GisApp/places/PlaceTool.types";
import type { FormType } from "@avandar/ui/hooks";
import type { ReactNode } from "react";

type Props = {
  form: FormType<PlaceDraftValues>;
  isAddressFromSearch: boolean;
};

/** The place form's inputs: name, address, exposure window, and notes. */
export function PlaceFormFields({
  form,
  isAddressFromSearch,
}: Props): ReactNode {
  const { t } = useLingui();
  return (
    <>
      <TextInput
        size="xs"
        withAsterisk
        label={t`Place name`}
        {...form.getInputProps("name")}
      />
      <TextInput
        size="xs"
        label={t`Address`}
        {...form.getInputProps("address")}
      />
      {isAddressFromSearch ? (
        <Group gap="xs">
          <GeoapifyAttribution />
          <OpenStreetMapAttribution />
        </Group>
      ) : null}
      <TextInput
        size="xs"
        type="datetime-local"
        label={t`Exposure starts`}
        {...form.getInputProps("startsAt")}
      />
      <TextInput
        size="xs"
        type="datetime-local"
        label={t`Exposure ends`}
        {...form.getInputProps("endsAt")}
      />
      <Textarea
        size="xs"
        rows={3}
        label={t`Notes`}
        {...form.getInputProps("notes")}
      />
    </>
  );
}
