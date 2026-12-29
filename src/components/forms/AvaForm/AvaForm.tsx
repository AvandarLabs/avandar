import { useForm } from "@avandar/ui/hooks";
import { useLingui } from "@lingui/react/macro";
import { Stack } from "@mantine/core";
import { useImperativeHandle, useMemo, useRef } from "react";
import { AvaFormElementList } from "@/components/forms/AvaForm/AvaFormElementList";
import { AvaFormSubmitRow } from "@/components/forms/AvaForm/AvaFormSubmitRow";
import { AvaTextFieldWatchers } from "@/components/forms/AvaForm/AvaTextFieldWatchers/AvaTextFieldWatchers";
import {
  buildAvaFormInitializer,
  hydrateAvaFormFields,
} from "@/components/forms/AvaForm/buildAvaFormConfig";
import type {
  AvaFieldsForm,
  AvaFormRef,
  FormFieldSchema,
  GenericFormSchemaRecord,
  ValidBaseValueType,
  ValuesOfFieldRecord,
} from "@/components/forms/AvaForm/AvaForm.types";
import type { StringKeyOf } from "@avandar/utils";
import type { ReactElement, ReactNode, Ref } from "react";

type Props<
  FieldSchemaRecord extends Record<
    string,
    FormFieldSchema<string, Record<string, ValidBaseValueType>>
  >,
  FieldKey extends StringKeyOf<FieldSchemaRecord>,
  FormValues extends ValuesOfFieldRecord<FieldSchemaRecord>,
> = {
  /** Content to show at the top of the form. */
  introContent?: ReactNode;

  /** A record of field schemas. */
  fields: FieldSchemaRecord;

  /**
   * An array of the form elements to render.
   * A form element can either be a field key (in which case we'd render the
   * form input according to the field schema, specified in `fields`), or it
   * can be an arbitrary React node (in which case we'd render it as is).
   *
   * The ability to specify arbitrary React nodes allows for more flexibility
   * in the form's layout, by letting us inject dividers, titles, etc.
   */
  formElements: ReadonlyArray<FieldKey | ReactElement | null | undefined>;

  /** Whether to hide the submit button. */
  hideSubmitButton?: boolean;

  /** Content to show at the bottom of the form. */
  outroContent?: ReactNode;

  /** Whether to disable the submit button while the form is unchanged. */
  disableSubmitWhileUnchanged?: boolean;

  /** The alignment of the submit button. */
  buttonAlignment?: "right" | "left";

  /** The function to call when the form is submitted. */
  onSubmit?: (
    values: FormValues,
    event: React.FormEvent<HTMLFormElement> | undefined,
  ) => void;

  /** Whether the submit button is loading/spinning. */
  submitIsLoading?: boolean;

  /** Whether the submit button is disabled. */
  submitIsDisabled?: boolean;

  /** The ref to the AvaForm */
  ref?: Ref<AvaFormRef<FormValues>>;

  /** The function to call when a key is pressed down. */
  onKeyDown?: (event: React.KeyboardEvent<HTMLFormElement>) => void;
};

function useAvaFormInstance<
  FieldSchemaRecord extends GenericFormSchemaRecord,
  FieldKey extends StringKeyOf<FieldSchemaRecord>,
  FormValues extends ValuesOfFieldRecord<FieldSchemaRecord>,
>(options: {
  fields: FieldSchemaRecord;
  ref: Ref<AvaFormRef<FormValues>> | undefined;
  formNodeRef: React.RefObject<HTMLFormElement | null>;
}) {
  const { fields, ref, formNodeRef } = options;
  const { t } = useLingui();
  const improvedFields = useMemo(() => {
    return hydrateAvaFormFields<FieldSchemaRecord, FieldKey, FormValues>(
      fields,
    );
    // Only generate hydrated field schemas once on mount.
    // oxlint-disable-next-line react/exhaustive-deps
  }, []);
  const formInitializer = useMemo(() => {
    return buildAvaFormInitializer<FieldSchemaRecord, FieldKey, FormValues>(
      improvedFields,
      {
        nonStringText: t`Received a non-string value for a text field`,
        nonStringSelect: t`Received a non-string value for a select field`,
      },
    );
    // Only generate the form initializer once on mount.
    // oxlint-disable-next-line react/exhaustive-deps
  }, []);
  const form = useForm(formInitializer);

  useImperativeHandle(ref, () => {
    return {
      getForm: () => {
        return form;
      },
      getFormNode: () => {
        return formNodeRef.current;
      },
      getFormValues: () => {
        return form.getValues();
      },
    };
  }, [form, formNodeRef]);

  /* oxlint-disable-next-line avandar/no-double-assertion --
     TypeScript cannot tell that a field key is one of the paths of a generic
     FormValues. AvaFormTypeTests proves it for real ones. */
  const fieldsForm = form as unknown as AvaFieldsForm<
    StringKeyOf<FieldSchemaRecord>
  >;

  return { improvedFields, form, fieldsForm };
}

/**
 * A basic form component that renders a form with a submit button.
 *
 * This is a wrapper around the `useForm` hook and provides a far more
 * convenient way of specifying form fields by abstracting a lot of the logic
 * and handlers.
 */
export function AvaForm<
  FieldSchemaRecord extends GenericFormSchemaRecord,
  FieldKey extends StringKeyOf<FieldSchemaRecord>,
  FormValues extends ValuesOfFieldRecord<FieldSchemaRecord>,
>(props: Props<FieldSchemaRecord, FieldKey, FormValues>): JSX.Element {
  const formNodeRef = useRef<HTMLFormElement>(null);
  const { improvedFields, form, fieldsForm } = useAvaFormInstance<
    FieldSchemaRecord,
    FieldKey,
    FormValues
  >({ fields: props.fields, ref: props.ref, formNodeRef });
  const isDirty = form.useDirty();
  const isSubmitDisabled =
    props.submitIsLoading ||
    (props.disableSubmitWhileUnchanged && !isDirty) ||
    props.submitIsDisabled;

  return (
    <form
      ref={formNodeRef}
      onSubmit={form.onSubmit((values, event) => {
        props.onSubmit?.(values, event);
      })}
      onKeyDown={props.onKeyDown}
    >
      <AvaTextFieldWatchers form={fieldsForm} fields={improvedFields} />
      <Stack gap="md">
        <AvaFormElementList
          form={fieldsForm}
          fields={props.fields}
          improvedFields={improvedFields}
          formElements={props.formElements}
          introContent={props.introContent}
          outroContent={props.outroContent}
        />
        {props.hideSubmitButton ? null : (
          <AvaFormSubmitRow
            buttonAlignment={props.buttonAlignment}
            submitIsLoading={props.submitIsLoading}
            isSubmitDisabled={isSubmitDisabled}
          />
        )}
      </Stack>
    </form>
  );
}
