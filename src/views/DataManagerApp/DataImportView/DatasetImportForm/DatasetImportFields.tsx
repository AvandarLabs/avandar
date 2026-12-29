import { SimpleGrid, TextInput } from "@mantine/core";
import type { DatasetImportFormValues } from "./DatasetImportForm.types";
import type { FormType } from "@avandar/ui/hooks";
import type { ReactNode } from "react";

/** Inputs accepted by dataset import fields. */
export type DatasetImportFieldsProps = {
  descriptionLabel: string;
  descriptionPlaceholder: string;
  form: FormType<DatasetImportFormValues>;
  nameLabel: string;
  namePlaceholder: string;
};

/**
 * The two text fields the user fills in.
 *
 * They sit side by side rather than stacked: two short single-line fields
 * stacked full-width across a wide view leave the eye travelling further
 * than the content justifies.
 */
export function DatasetImportFields({
  descriptionLabel,
  descriptionPlaceholder,
  form,
  nameLabel,
  namePlaceholder,
}: Readonly<DatasetImportFieldsProps>): ReactNode {
  return (
    <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md" maw={880}>
      <TextInput
        label={nameLabel}
        placeholder={namePlaceholder}
        required
        {...form.getInputProps("name")}
      />
      <TextInput
        label={descriptionLabel}
        placeholder={descriptionPlaceholder}
        {...form.getInputProps("description")}
      />
    </SimpleGrid>
  );
}
