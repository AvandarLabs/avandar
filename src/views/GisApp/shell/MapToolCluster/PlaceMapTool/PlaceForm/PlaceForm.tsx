import { useForm } from "@avandar/ui/hooks";
import { matchLiteral } from "@avandar/utils";
import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { Button, Group, Stack, Text } from "@mantine/core";
import { useState } from "react";
import { validatePlaceInput } from "@/clients/places/validatePlaceInput/validatePlaceInput";
import { PlaceFormFields } from "@/views/GisApp/shell/MapToolCluster/PlaceMapTool/PlaceForm/PlaceFormFields";
import type {
  PlaceCoordinate,
  PlaceInput,
} from "@/clients/places/places.types";
import type { PlaceInputInvalidReason } from "@/clients/places/validatePlaceInput/validatePlaceInput";
import type {
  PlaceDraft,
  PlaceDraftValues,
} from "@/views/GisApp/places/PlaceTool.types";
import type { I18n } from "@lingui/core";
import type { ReactNode } from "react";

type Props = {
  draft: PlaceDraft;
  coordinate: PlaceCoordinate;
  isSaving: boolean;
  onChangeLocation: (values: PlaceDraftValues) => void;
  onSubmit: (input: PlaceInput) => void;
};

function _reasonToMessage({
  reason,
  i18n,
}: {
  reason: PlaceInputInvalidReason;
  i18n: I18n;
}): string {
  return i18n._(
    matchLiteral(reason, {
      nameRequired: msg`Give the place a name.`,
      nameTooLong: msg`Keep the name under 200 characters.`,
      addressTooLong: msg`Keep the address under 500 characters.`,
      notesTooLong: msg`Keep the notes under 2,000 characters.`,
      latitudeOutOfRange: msg`The latitude must be between -90 and 90.`,
      longitudeOutOfRange: msg`The longitude must be between -180 and 180.`,
      invalidDateTime: msg`Enter each exposure time as a date and a time.`,
      endsBeforeStarts: msg`The exposure must end after it starts.`,
    }),
  );
}

type SubmitPlaceValuesOptions = {
  values: PlaceDraftValues;
  coordinate: PlaceCoordinate;
  i18n: I18n;
  setErrorMessage: (message: string | undefined) => void;
  onSubmit: (input: PlaceInput) => void;
};

function _submitPlaceValues(options: SubmitPlaceValuesOptions): void {
  const result = validatePlaceInput({
    ...options.values,
    ...options.coordinate,
  });
  if (result.type === "invalid") {
    options.setErrorMessage(
      _reasonToMessage({ reason: result.reason, i18n: options.i18n }),
    );
    return;
  }
  options.setErrorMessage(undefined);
  options.onSubmit(result.input);
}

function _renderLocationHeader(options: {
  label: string;
  actionLabel: string;
  onChangeLocation: () => void;
}): ReactNode {
  return (
    <Group justify="space-between" gap="xs" wrap="nowrap">
      <Text size="xs" c="dimmed">
        {options.label}
      </Text>
      <Button
        size="compact-xs"
        variant="subtle"
        color="neutral"
        onClick={options.onChangeLocation}
      >
        {options.actionLabel}
      </Button>
    </Group>
  );
}

/**
 * Names and dates one place at a picked location, then hands a validated
 * `PlaceInput` to `onSubmit`. Shown by the place tool once a location is set.
 */
export function PlaceForm(props: Readonly<Props>): ReactNode {
  const { draft, coordinate, isSaving, onChangeLocation, onSubmit } = props;
  const { t, i18n } = useLingui();
  const [errorMessage, setErrorMessage] = useState<string | undefined>();
  const form = useForm<PlaceDraftValues>({ initialValues: draft.values });
  const latitude = coordinate.latitude.toFixed(5);
  const longitude = coordinate.longitude.toFixed(5);
  const onFormSubmit = form.onSubmit((values) => {
    _submitPlaceValues({ values, coordinate, i18n, setErrorMessage, onSubmit });
  });
  return (
    <form onSubmit={onFormSubmit}>
      <Stack gap="xs">
        {_renderLocationHeader({
          label: t`Location: ${latitude}, ${longitude}`,
          actionLabel: t`Change location`,
          onChangeLocation: () => {
            onChangeLocation(form.getValues());
          },
        })}
        <PlaceFormFields
          form={form}
          isAddressFromSearch={draft.isAddressFromSearch}
        />
        {errorMessage ? (
          <Text size="xs" c="danger" role="alert">
            {errorMessage}
          </Text>
        ) : null}
        <Button type="submit" size="xs" loading={isSaving}>
          {t`Save place`}
        </Button>
      </Stack>
    </form>
  );
}
