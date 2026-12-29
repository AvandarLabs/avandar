import { Center, Loader } from "@mantine/core";
import { AppView } from "@/components/layouts/AppView/AppView";
import type { ReactNode } from "react";

type Props = {
  label: string;
};

/** Centered loading indicator for CrosswalkView. */
export function CrosswalkLoadingView({ label }: Readonly<Props>): ReactNode {
  return (
    <AppView>
      <Center flex={1} p="lg">
        <Loader size="sm" role="status" aria-label={label} />
      </Center>
    </AppView>
  );
}
