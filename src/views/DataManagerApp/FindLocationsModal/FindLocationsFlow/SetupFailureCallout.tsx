import { useLingui } from "@lingui/react/macro";
import { Button } from "@mantine/core";
import { FindLocationsCallout } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/FindLocationsCallout";

type Props = Readonly<{
  /** Reads the dataset's columns and saved settings again. */
  onRetry: () => void;
}>;

/**
 * Says that the dataset's columns or saved address settings could not be
 * read, in place of the page that needs them.
 */
export function SetupFailureCallout({ onRetry }: Props): JSX.Element {
  const { t } = useLingui();
  return (
    <FindLocationsCallout
      title={t`This dataset could not be read`}
      message={t`Check your internet connection, then try again.`}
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
