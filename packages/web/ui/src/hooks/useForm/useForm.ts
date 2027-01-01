import { beginIntention } from "@avandar/utils";
import { useForm as mantineUseForm } from "@mantine/form";
import { useCallback, useRef } from "react";
import type { Intention, ObjectPaths, UnknownObject } from "@avandar/utils";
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
 * Mantine's `useForm`, with paths and values typed by the form's values. Use
 * it for any form in place of Mantine's own hook, whose path arguments accept
 * any string.
 *
 * The form is uncontrolled: typing re-renders the input being typed in, not
 * the component that calls this hook. A component that shows a form value
 * subscribes to it with `form.useWatchValue`.
 *
 * ```ts
 * const form = useForm({ initialValues: { name: "", tags: [] as string[] } });
 * form.getInputProps("name");
 * form.insertListItem("tags", "new");
 * ```
 *
 * @param formOptions Mantine's form options, with a stricter `validate`.
 * @returns The form.
 */
export function useForm<
  FormValues extends UnknownObject,
  TransformValues = FormValues,
  FormPath extends ObjectPaths<FormValues> = ObjectPaths<FormValues>,
>(
  formOptions: UseFormInput<FormValues, TransformValues, FormPath>,
): FormType<FormValues, TransformValues, FormPath> {
  const intentionRef = useRef<Intention | undefined>(undefined);
  const form = mantineUseForm<FormValues, TransformValues>({
    ...(formOptions as MantineUseFormInput<FormValues, TransformValues>),
    // Mantine also calls this for a reset.
    onValuesChange: (values, previousValues) => {
      intentionRef.current = undefined;
      formOptions.onValuesChange?.(values, previousValues);
    },
  });
  const getIntention = useCallback(() => {
    intentionRef.current ??= beginIntention();
    return intentionRef.current;
  }, []);

  return {
    ...form,
    getIntention,
    useFieldWatch: form.watch,
  } as FormType<FormValues, TransformValues, FormPath>;
}

export type { FormType };
