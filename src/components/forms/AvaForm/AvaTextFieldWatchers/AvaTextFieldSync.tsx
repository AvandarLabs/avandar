import type { AvaFieldsForm } from "@/components/forms/AvaForm/AvaForm.types";
import type { ReactNode } from "react";

type Props<FieldKey extends string> = {
  form: AvaFieldsForm<FieldKey, string>;

  /** The field that follows another one. */
  fieldKey: FieldKey;

  /** The field it follows. */
  syncFrom: FieldKey;

  /** Turns the followed field's text into this field's. A copy if not set. */
  transform?: (value: string) => string;
};

/**
 * Keeps a text field equal to another field until the user focuses it.
 * Renders nothing. `AvaTextFieldWatchers` renders one for each text field
 * with a `syncWhileUntouched`.
 */
export function AvaTextFieldSync<FieldKey extends string>({
  form,
  fieldKey,
  syncFrom,
  transform,
}: Readonly<Props<FieldKey>>): ReactNode {
  form.useFieldWatch(syncFrom, ({ value }) => {
    if (form.isTouched(fieldKey)) {
      return;
    }
    const sourceText = value ?? "";
    form.setFieldValue(
      fieldKey,
      transform ? transform(sourceText) : sourceText,
      { forceUpdate: false },
    );
  });
  return null;
}
