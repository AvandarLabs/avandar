import { useForm as mantineUseForm } from "@mantine/form";
import { useKeysAndPropsCallback } from "@ui/hooks/useForm/useKeysAndPropsCallback";
import type { ObjectPaths, UnknownObject } from "@avandar/utils";
import type {
  FormErrors,
  UseFormInput as MantineUseFormInput,
  formRootRule,
} from "@mantine/form";
import type { FormType } from "@ui/hooks/useForm/useForm.types";
import type { Merge } from "type-fest";

// Improved type safety for `path` argument in a Rule function
/** Public type for rule fn. */
export type RuleFn<
  Value,
  FullFormValues,
  FormPath extends ObjectPaths<FullFormValues>,
> = (value: Value, values: FullFormValues, path: FormPath) => React.ReactNode;

// Improved type safety for form rules to better handle nullable values and
// discriminated unions
/** Public type for form rule. */
export type FormRule<
  Value,
  FullFormValues,
  FormPath extends ObjectPaths<FullFormValues>,
> =
  NonNullable<Value> extends ReadonlyArray<infer ListElementType>
    ?
        | ({
            [K in keyof NonNullable<ListElementType>]?:
              | RuleFn<
                  NonNullable<ListElementType>[K],
                  FullFormValues,
                  FormPath
                >
              | (NonNullable<ListElementType>[K] extends ReadonlyArray<
                  infer NestedListItem
                >
                  ? FormRulesRecord<NestedListItem, FullFormValues, FormPath>
                  : NonNullable<ListElementType>[K] extends UnknownObject
                    ? FormRulesRecord<
                        NonNullable<ListElementType>[K],
                        FullFormValues,
                        FormPath
                      >
                    : never);
          } & {
            [formRootRule]?: RuleFn<Value, FullFormValues, FormPath>;
          })
        | RuleFn<Value, FullFormValues, FormPath>
    : NonNullable<Value> extends UnknownObject
      ?
          | FormRulesRecord<Value, FullFormValues, FormPath>
          | RuleFn<Value, FullFormValues, FormPath>
      : RuleFn<Value, FullFormValues, FormPath>;

// Improved type safety for a FormRules record in how it handles potentially
// nullable types
/** Public type for form rules record. */
export type FormRulesRecord<
  FormValues,
  FullFormValues,
  FormPath extends ObjectPaths<FullFormValues> = ObjectPaths<FullFormValues>,
> = {
  [Key in keyof NonNullable<FormValues>]?: FormRule<
    NonNullable<FormValues>[Key],
    FullFormValues,
    FormPath
  >;
} & {
  [formRootRule]?: RuleFn<FormValues, FullFormValues, FormPath>;
};

/**
 * Mantine's `UseFormInput` type with improved type safety for the `validate`
 * option.
 */
export type UseFormInput<
  FormValues extends UnknownObject,
  TransformValues = FormValues,
  FormPath extends ObjectPaths<FormValues> = ObjectPaths<FormValues>,
> = Merge<
  MantineUseFormInput<FormValues, TransformValues>,
  {
    validate?:
      | FormRulesRecord<FormValues, FormValues, FormPath>
      | ((values: FormValues) => FormErrors);
  }
>;

/**
 * `useForm` extends the functionality of the mantine useForm hook by adding
 * a tuple of `form` and a `formSetters` object with improved type safety.
 *
 * ```ts
 * const [form, formSetters] = useForm<Values>(formOptions);
 * formSetters.insertListItem("fields", newField);
 * ```
 *
 * @param formOptions - The options for the form.
 * @returns A tuple of [form, formSetters]
 */
export function useForm<
  FormValues extends UnknownObject,
  TransformValues = FormValues,
  FormPath extends ObjectPaths<FormValues> = ObjectPaths<FormValues>,
>(
  formOptions: UseFormInput<FormValues, TransformValues, FormPath>,
): FormType<FormValues, TransformValues, FormPath> {
  // Mantine v10 defaults to uncontrolled forms. The app's forms read
  // `form.values` during render, so they stay controlled unless a caller opts
  // out.
  const form = mantineUseForm<FormValues, TransformValues>({
    mode: "controlled",
    ...(formOptions as MantineUseFormInput<FormValues, TransformValues>),
  });

  const keysAndProps = useKeysAndPropsCallback(form);

  return {
    ...form,
    keysAndProps,
    useFieldWatch: form.watch,
  } as FormType<FormValues, TransformValues, FormPath>;
}

export type { FormType };
