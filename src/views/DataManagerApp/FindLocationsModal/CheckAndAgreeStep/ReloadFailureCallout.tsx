import { useLingui } from "@lingui/react/macro";
import { Button } from "@mantine/core";
import { FindLocationsCallout } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/FindLocationsCallout";

type Props = Readonly<{
  /** Reloads the dataset without saving again. */
  onRetry: () => void;
}>;

/** Says that the settings were saved but the dataset was not reloaded. */
export function ReloadFailureCallout({ onRetry }: Props): JSX.Element {
  const { t } = useLingui();
  return (
    <FindLocationsCallout
      title={t`Your address settings were saved, but the dataset could not be reloaded`}
      message={t`No address was sent. Check your internet connection, then try again.`}
    >
      <Button
        variant="default"
        size="compact-sm"
        w="fit-content"
        onClick={onRetry}
      >
        {t`Try again`}
      </Button>
    </FindLocationsCallout>
  );
}
