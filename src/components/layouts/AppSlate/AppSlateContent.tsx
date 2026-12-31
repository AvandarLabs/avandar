import { Container, Flex, Paper } from "@mantine/core";
import css from "@/components/layouts/AppSlate/AppSlate.module.css";
import { AppToolbar } from "@/components/layouts/AppSlate/AppToolbar/AppToolbar";
import type { ContainerProps } from "@mantine/core";
import type { ReactNode } from "react";

type Props = {
  children: ReactNode;
  floatingToolbar: boolean;
  title?: string;
  toolbarButtonSection?: ReactNode;
  containerProps?: ContainerProps;
};

/** Renders the toolbar and scrollable view inside the AppSlate frame. */
export function AppSlateContent({
  children,
  floatingToolbar,
  title,
  toolbarButtonSection,
  containerProps,
}: Readonly<Props>): ReactNode {
  return (
    <Paper className={css.slate}>
      <Flex direction="column" mih={0} flex={1} gap={0}>
        <AppToolbar title={title} floatingToolbar={floatingToolbar}>
          {toolbarButtonSection}
        </AppToolbar>
        <Container
          w="100%"
          fluid
          bg="neutral.0"
          flex={1}
          p={0}
          h="100%"
          style={{ overflow: "auto" }}
          {...containerProps}
        >
          {children}
        </Container>
      </Flex>
    </Paper>
  );
}
