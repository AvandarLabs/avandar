import { useLingui } from "@lingui/react/macro";
import { Loader, TextInput } from "@mantine/core";
import { IconCheck } from "@tabler/icons-react";
import css from "./VanitySlugField.module.css";
import type { VanitySlugFieldProps } from "@/views/DashboardApp/DashboardShareModal/VanitySlugField/VanitySlugField";
import type { ReactNode } from "react";

type Props = Omit<VanitySlugFieldProps, "urlPrefix">;

/** Text input with availability status indicator for a vanity slug. */
export function VanitySlugInput({
  slugInput,
  normalisedSlug,
  errorMessage,
  hasPendingCheck,
  isAccepted,
  onChange,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const rightSection = !normalisedSlug ? null : hasPendingCheck ? (
    <Loader size="xs" />
  ) : isAccepted ? (
    <IconCheck
      size={18}
      color="var(--mantine-color-teal-6)"
      aria-label={t`Custom URL is available`}
    />
  ) : null;
  return (
    <TextInput
      className={css.vanitySlugFieldInput}
      classNames={{ input: css.vanitySlugFieldInputControl }}
      aria-label={t`Custom URL path`}
      placeholder={t`e.g. cholera-outbreak-2024`}
      value={slugInput}
      onChange={(event) => {
        onChange(event.currentTarget.value);
      }}
      error={errorMessage}
      rightSection={rightSection}
      rightSectionWidth={36}
    />
  );
}
