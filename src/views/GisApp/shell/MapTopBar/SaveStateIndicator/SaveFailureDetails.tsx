import { Popover, Text, UnstyledButton } from "@mantine/core";
import { IconChevronDown } from "@tabler/icons-react";
import css from "@/views/GisApp/shell/MapTopBar/SaveStateIndicator/SaveStateIndicator.module.css";
import type { ReactNode } from "react";

type Props = { label: string; children: ReactNode };

/** Reveals the full save failure when the compact label truncates. */
export function SaveFailureDetails({
  label,
  children,
}: Readonly<Props>): ReactNode {
  return (
    <Popover
      position="bottom-start"
      width={280}
      shadow="md"
      hideDetached={false}
    >
      <Popover.Target>
        <UnstyledButton
          className={css.saveStateIndicatorDisclosure}
          aria-label={label}
        >
          {children}
          <IconChevronDown size={12} aria-hidden />
        </UnstyledButton>
      </Popover.Target>
      <Popover.Dropdown p="xs">
        <Text size="sm">{label}</Text>
      </Popover.Dropdown>
    </Popover>
  );
}
