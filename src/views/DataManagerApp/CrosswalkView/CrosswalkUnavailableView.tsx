import { Callout } from "@avandar/ui";
import { Center } from "@mantine/core";
import { AppView } from "@/components/layouts/AppView/AppView";
import type { ReactNode } from "react";

type Props = {
  title: string;
  message: string;
};

/** Full-view callout shown when a crosswalk fails to load or is missing. */
export function CrosswalkUnavailableView(props: Readonly<Props>): ReactNode {
  return (
    <AppView>
      <Center flex={1} p="lg">
        <Callout maw={520} title={props.title} message={props.message} />
      </Center>
    </AppView>
  );
}
