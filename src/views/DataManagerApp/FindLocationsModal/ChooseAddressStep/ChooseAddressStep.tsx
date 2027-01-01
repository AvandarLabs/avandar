import { useLingui } from "@lingui/react/macro";
import { Button, Stack, Text } from "@mantine/core";
import { AddressExamples } from "@/views/DataManagerApp/FindLocationsModal/ChooseAddressStep/AddressExamples/AddressExamples";
import { CountryAndLanguageFields } from "@/views/DataManagerApp/FindLocationsModal/ChooseAddressStep/CountryAndLanguageFields";
import { OrderedColumnPicker } from "@/views/DataManagerApp/FindLocationsModal/ChooseAddressStep/OrderedColumnPicker/OrderedColumnPicker";
import { useFindLocationsContext } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/FindLocationsContext";
import { FindLocationsFooter } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/FindLocationsFooter";
import { FindLocationsStepHeading } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/FindLocationsStepHeading";
import type { AddressSettingsDraft } from "@/views/DataManagerApp/FindLocationsModal/findLocations.types";

type Props = Readonly<{
  draft: AddressSettingsDraft;
  onDraftChange: (draft: AddressSettingsDraft) => void;
  onNext: () => void;
}>;

/** The address columns, most specific first, and where and how to match. */
function AddressSettingsFields({
  draft,
  onDraftChange,
}: Pick<Props, "draft" | "onDraftChange">): JSX.Element {
  const { choices } = useFindLocationsContext();
  return (
    <>
      <OrderedColumnPicker
        choices={choices}
        selectedColumnIds={draft.addressColumnIds}
        onChange={(addressColumnIds) => {
          onDraftChange({ ...draft, addressColumnIds });
        }}
      />
      <CountryAndLanguageFields
        countryCode={draft.countryCode}
        language={draft.language}
        onCountryChange={(countryCode) => {
          onDraftChange({ ...draft, countryCode });
        }}
        onLanguageChange={(language) => {
          onDraftChange({ ...draft, language });
        }}
      />
    </>
  );
}

/**
 * Page 1 of Find locations: which columns make the address and in what
 * order, which country the addresses are in, and which language to match
 * in. Shows three example addresses read in the browser. Nothing is sent
 * anywhere from this page.
 */
export function ChooseAddressStep({ draft, onDraftChange, onNext }: Props): JSX.Element {
  const { t } = useLingui();
  const canGoNext = draft.addressColumnIds.length > 0 && draft.countryCode !== undefined;
  return (
    <Stack gap="md">
      <FindLocationsStepHeading>{t`Which columns hold the address?`}</FindLocationsStepHeading>
      <Text size="sm" c="dimmed">
        {t`List the address columns from most specific to least, for example street, then district, then city. When a full address is not found, the next lookup leaves out the first column.`}
      </Text>
      <AddressSettingsFields draft={draft} onDraftChange={onDraftChange} />
      <AddressExamples addressColumnIds={draft.addressColumnIds} />
      <FindLocationsFooter>
        <Button disabled={!canGoNext} onClick={onNext}>{t`Next`}</Button>
      </FindLocationsFooter>
    </Stack>
  );
}
