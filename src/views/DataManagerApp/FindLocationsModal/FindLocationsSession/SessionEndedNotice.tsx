import { useLingui } from "@lingui/react/macro";
import { Button, Stack, Text } from "@mantine/core";
import { FindLocationsFooter } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/FindLocationsFooter";
import { FindLocationsStepHeading } from "@/views/DataManagerApp/FindLocationsModal/FindLocationsFlow/FindLocationsStepHeading";

type Props = Readonly<{
  /** Opens the window again in the session there is now. */
  onStartOver: () => void;
}>;

/**
 * Takes the place of the pages once the session they worked in has ended. It
 * waits for the person, because what they chose and agreed to is gone.
 */
export function SessionEndedNotice({ onStartOver }: Props): JSX.Element {
  const { t } = useLingui();
  return (
    <Stack gap="md">
      <FindLocationsStepHeading>
        {t`Find locations stopped`}
      </FindLocationsStepHeading>
      <Text size="sm">
        {t`Your sign-in, internet connection or access to this dataset changed while this window was open. Start over to choose the address again. A run that already started keeps going.`}
      </Text>
      <FindLocationsFooter>
        <Button onClick={onStartOver}>{t`Start over`}</Button>
      </FindLocationsFooter>
    </Stack>
  );
}
