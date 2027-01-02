import { useLingui } from "@lingui/react/macro";
import { match } from "ts-pattern";
import { ReloadFailureCallout } from "@/views/DataManagerApp/FindLocationsModal/CheckAndAgreeStep/ReloadFailureCallout";
import { FindLocationsCallout } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/FindLocationsCallout";
import type { AgreementFailure } from "@/views/DataManagerApp/FindLocationsModal/CheckAndAgreeStep/useAgreeAndPreview";

type Props = Readonly<{
  failure: AgreementFailure;

  /** Reloads the dataset without saving again. */
  onRetryReload: () => void;
}>;

function useRefusalMessages(): Record<
  Extract<AgreementFailure, { kind: "refused" }>["hint"],
  string
> {
  const { t } = useLingui();
  return {
    dataset_editor_required: t`You no longer have edit access to this dataset. Ask a workspace admin for it, then agree again.`,
    data_sources_editor_required: t`Finding locations adds three columns to this dataset, and you need edit access to Data Sources for that. Ask a workspace admin for it, then agree again.`,
    dataset_source_unsupported: t`This dataset is made from other datasets. Open the dataset that holds the addresses and find its locations instead.`,
    geocoding_settings_invalid: t`The address columns, country, or language were not accepted. Go back and choose them again.`,
    column_not_in_dataset: t`One of the address columns is no longer in this dataset. Go back and choose the columns again.`,
    changed: t`The saved settings changed somewhere else while this page was open. Check what will be sent, then select Agree and preview again.`,
    unread: t`No address was sent. Check your internet connection, then select Agree and preview again.`,
  };
}

/**
 * Why agreeing did not open the preview and what to do about it. It tells a
 * save that was refused from one with no answer, from one that worked while
 * the dataset could not be reloaded, and from an agreement whose session
 * ended.
 */
export function AgreementFailureCallout({
  failure,
  onRetryReload,
}: Props): JSX.Element {
  const { t } = useLingui();
  const refusalMessages = useRefusalMessages();
  return match(failure)
    .with({ kind: "refused" }, ({ hint }) => {
      return (
        <FindLocationsCallout
          title={t`Your address settings were not saved`}
          message={refusalMessages[hint]}
        />
      );
    })
    .with({ kind: "unconfirmed" }, () => {
      return (
        <FindLocationsCallout
          title={t`We could not confirm that your address settings were saved`}
          message={t`No address was sent. Check your internet connection, then select Agree and preview again.`}
        />
      );
    })
    .with({ kind: "columnRemoved" }, () => {
      return (
        <FindLocationsCallout
          title={t`The dataset changed`}
          message={refusalMessages.column_not_in_dataset}
        />
      );
    })
    .with({ kind: "sessionEnded" }, () => {
      return (
        <FindLocationsCallout
          title={t`The earlier agreement has ended`}
          message={t`No address was sent. The sign-in or the access to this dataset changed, so check what will be sent, then select Agree and preview again.`}
        />
      );
    })
    .with({ kind: "notReloaded" }, () => {
      return <ReloadFailureCallout onRetry={onRetryReload} />;
    })
    .exhaustive();
}
