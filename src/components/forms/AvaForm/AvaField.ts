import type {
  AnyFormValues,
  SelectFieldSchema,
  TextFieldSchema,
} from "@/components/forms/AvaForm/AvaForm.types";
import type { SelectData } from "@avandar/ui";

/** Shared ava field configuration. */
export const AvaField = {
  /** Text exposed by `AvaField`. */
  text: <
    FieldKey extends string,
    FormValues extends AnyFormValues & Record<FieldKey, string>,
  >(
    options: Omit<TextFieldSchema<FieldKey, FormValues>, "type">,
  ): TextFieldSchema<FieldKey, FormValues> => {
    return {
      type: "text",
      ...options,
    };
  },

  /** Email exposed by `AvaField`. */
  email: <
    FieldKey extends string,
    FormValues extends AnyFormValues & Record<FieldKey, string>,
  >(
    options: Omit<TextFieldSchema<FieldKey, FormValues>, "type">,
  ): TextFieldSchema<FieldKey, FormValues> => {
    return {
      type: "text",
      semanticType: "email",
      // TODO(jpsyx): fill in the isEmail validation function here
      ...options,
    };
  },

  /** Select exposed by `AvaField`. */
  select: <FieldKey extends string, Data extends SelectData<string>>(
    options: Omit<SelectFieldSchema<FieldKey, Data>, "type">,
  ): SelectFieldSchema<FieldKey, Data> => {
    return {
      type: "select",
      ...options,
    };
  },
};
