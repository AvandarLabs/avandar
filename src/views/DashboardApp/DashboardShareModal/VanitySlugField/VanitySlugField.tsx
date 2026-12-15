import { Trans } from "@lingui/react/macro";
import { Stack, Text, Title } from "@mantine/core";
import { VanitySlugInput } from "@/views/DashboardApp/DashboardShareModal/VanitySlugField/VanitySlugInput";
import css from "./VanitySlugField.module.css";
import type { ReactNode } from "react";

/** Inputs accepted by vanity slug field. */
export type VanitySlugFieldProps = {
  slugInput: string;
  normalisedSlug: string;
  errorMessage?: string;
  hasPendingCheck: boolean;
  isAccepted: boolean;
  onChange: (slugInput: string) => void;
  /**
   * When set, the heading is omitted and this string is shown immediately
   * before the path field, e.g. `https://app.example.com/d/`.
   */
  urlPrefix?: string;
};

/** Edits the optional public vanity URL. */
export function VanitySlugField({
  urlPrefix,
  ...inputProps
}: Readonly<VanitySlugFieldProps>): ReactNode {
  const input = <VanitySlugInput {...inputProps} />;
  if (urlPrefix) {
    return (
      <Stack gap={4} className={css.vanitySlugFieldEditor}>
        <div className={css.vanitySlugFieldPrefixedRow}>
          <Text
            size="xs"
            c="dimmed"
            ff="monospace"
            className={css.vanitySlugFieldUrlPrefix}
            component="span"
          >
            {urlPrefix}
          </Text>
          {input}
        </div>
      </Stack>
    );
  }
  return (
    <Stack gap={4}>
      <Title order={5} fw={600}>
        <Trans>Custom URL (optional)</Trans>
      </Title>
      <Text size="xs" c="dimmed">
        <Trans>A short, memorable URL for flyers, reports, and QR codes.</Trans>
      </Text>
      {input}
    </Stack>
  );
}
