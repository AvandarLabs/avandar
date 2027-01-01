import { useLingui } from "@lingui/react/macro";
import { Loader } from "@mantine/core";
import { match } from "ts-pattern";
import { FindLocationsCallout } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/FindLocationsCallout";
import { PreviewMapLazy } from "@/views/DataManagerApp/FindLocationsModal/PreviewStep/PreviewMap/PreviewMapLazy";
import { PreviewResultList } from "@/views/DataManagerApp/FindLocationsModal/PreviewStep/PreviewResultList";
import type { PreviewLookupsState } from "@/views/DataManagerApp/FindLocationsModal/PreviewStep/usePreviewLookups";

type Props = Readonly<{ lookups: PreviewLookupsState }>;

/** The matches and their pins, or why they are not shown. */
export function PreviewMatches({ lookups }: Props): JSX.Element {
  const { t } = useLingui();
  return match(lookups)
    .with({ status: "lookingUp" }, () => {
      return <Loader size="sm" aria-label={t`Looking up the examples`} />;
    })
    .with({ status: "notAgreed" }, () => {
      return (
        <FindLocationsCallout
          title={t`The earlier agreement has ended`}
          message={t`The sign-in or the access to this dataset changed. Go back, check your choices, and agree again.`}
        />
      );
    })
    .with({ status: "settingsChanged" }, () => {
      return (
        <FindLocationsCallout
          title={t`The address settings changed`}
          message={t`They were saved again somewhere else after you agreed. Go back, check your choices, and agree again.`}
        />
      );
    })
    .with({ status: "failed", isRateLimited: true }, () => {
      return (
        <FindLocationsCallout
          title={t`Too many address lookups right now`}
          message={t`Wait a moment, then go back and agree again to see the preview. You can also go on to the run without it.`}
        />
      );
    })
    .with({ status: "failed" }, () => {
      return (
        <FindLocationsCallout
          title={t`The preview could not be loaded`}
          message={t`Check your internet connection, then go back and agree again to see the preview. You can also go on to the run without it.`}
        />
      );
    })
    .with({ status: "ready" }, ({ results }) => {
      const hasMatch = results.some((result) => {
        return result.kind === "matched";
      });
      return (
        <>
          <PreviewResultList results={results} />
          {hasMatch ? <PreviewMapLazy results={results} /> : null}
        </>
      );
    })
    .exhaustive();
}
