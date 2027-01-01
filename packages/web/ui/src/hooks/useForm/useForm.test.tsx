import { MantineProvider, TextInput } from "@mantine/core";
import { isNotEmpty, matchesField, when } from "@mantine/form";
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
} from "@testing-library/react";
import { useForm } from "@ui/hooks/useForm/useForm";
import { describe, expect, it, vi } from "vitest";
import type { Expect, IsEqual, UnknownObject } from "@avandar/utils";
import type { UseFieldReturnType } from "@mantine/form";
import type { FormType } from "@ui/hooks/useForm/useForm.types";

type ProfileValues = {
  name: string;
  nickname: string | null;
  address: { city: string; zip: number | null };
  contacts: Array<{ email: string; isPrimary: boolean }>;
};

type ProfileForm = FormType<ProfileValues>;

type ProfilePath =
  | "name"
  | "nickname"
  | "address"
  | "address.city"
  | "address.zip"
  | "contacts"
  | `contacts.${number}`
  | `contacts.${number}.email`
  | `contacts.${number}.isPrimary`;

type IsAssignable<Source, Target> = [Source] extends [Target] ? true : false;

/**
 * Type-level assertions on `FormType`. Each one fails to compile if a path
 * argument widens to `string`, or if a form of one shape is accepted where a
 * form of another shape is expected.
 */
export type FormTypeTests = [
  Expect<IsEqual<Parameters<ProfileForm["getInputProps"]>[0], ProfilePath>>,
  Expect<IsEqual<Parameters<ProfileForm["setFieldValue"]>[0], ProfilePath>>,
  Expect<IsEqual<Parameters<ProfileForm["useFieldWatch"]>[0], ProfilePath>>,
  Expect<IsEqual<Parameters<ProfileForm["useWatchValue"]>[0], ProfilePath>>,
  Expect<IsEqual<Parameters<ProfileForm["getField"]>[0], ProfilePath>>,
  Expect<
    IsEqual<Parameters<ProfileForm["useDirty"]>[0], ProfilePath | undefined>
  >,
  Expect<
    IsEqual<Parameters<ProfileForm["useTouched"]>[0], ProfilePath | undefined>
  >,
  Expect<IsEqual<ReturnType<ProfileForm["getValues"]>, ProfileValues>>,

  // A form is only interchangeable with a form of exactly the same values.
  // Were `name: string` accepted as `name: string | null`, the receiver could
  // write `null` into a string field. These two also fail if `FormType` is
  // declared as a type alias, which TypeScript compares less strictly.
  Expect<
    IsEqual<
      IsAssignable<
        FormType<{ name: string }>,
        FormType<{ name: string | null }>
      >,
      false
    >
  >,
  Expect<
    IsEqual<
      IsAssignable<
        FormType<{ name: string; age: number }>,
        FormType<{ name: string }>
      >,
      false
    >
  >,
];

function _readForm<Values extends UnknownObject>(
  form: FormType<Values>,
): Values {
  return form.getValues();
}

/**
 * Compile-only: a generic form keeps its value type when it is passed to
 * another generic function. With `FormType` as a type alias the inner call
 * does not compile, because `Values` cannot be inferred from it.
 */
export function readNamedForm<Values extends UnknownObject & { name: string }>(
  form: FormType<Values>,
): Values {
  return _readForm(form);
}

/**
 * Compile-only: each `@ts-expect-error` line is a mistake `FormType` must
 * catch, so the file stops compiling if one of them is ever accepted.
 */
export function useFormTypeContract(form: ProfileForm): void {
  form.setFieldValue("address.city", "Oslo");
  form.setFieldValue("address.zip", null);
  form.setFieldValue("contacts.0.email", "ada@example.com");
  form.setFieldValue("name", (previousName) => {
    return previousName.toUpperCase();
  });
  // @ts-expect-error - `address` has no `country`
  form.setFieldValue("address.country", "NO");
  // @ts-expect-error - `city` is a string
  form.setFieldValue("address.city", 3);
  // @ts-expect-error - `city` is not nullable
  form.setFieldValue("address.city", null);
  // @ts-expect-error - a contact's `email` is a string
  form.setFieldValue("contacts.0.email", true);

  form.getInputProps("contacts.0.isPrimary", { type: "checkbox" });
  // @ts-expect-error - a contact has no `phone`
  form.getInputProps("contacts.0.phone");

  form.useFieldWatch("address.zip", ({ value }) => {
    const zip: number | null = value;
    // @ts-expect-error - `zip` can be null
    const requiredZip: number = value;
    return [zip, requiredZip];
  });
}

/** Compile-only: the list operations accept only lists and their items. */
export function useFormListContract(form: ProfileForm): void {
  const contact = { email: "", isPrimary: false };

  form.insertListItem("contacts", contact);
  // @ts-expect-error - a contact needs `isPrimary`
  form.insertListItem("contacts", { email: "" });
  // @ts-expect-error - `name` is not a list
  form.insertListItem("name", "Ada");
  // @ts-expect-error - no field is named `friends`
  form.insertListItem("friends", contact);

  form.replaceListItem("contacts", 0, contact);
  // @ts-expect-error - a contact needs `isPrimary`
  form.replaceListItem("contacts", 0, { email: "" });
  // @ts-expect-error - `name` is not a list
  form.replaceListItem("name", 0, "Ada");
  // @ts-expect-error - no field is named `friends`
  form.replaceListItem("friends", 0, contact);

  form.removeListItem("contacts", 0);
  // @ts-expect-error - `name` is not a list
  form.removeListItem("name", 0);
  // @ts-expect-error - no field is named `friends`
  form.removeListItem("friends", 0);

  form.reorderListItem("contacts", { from: 0, to: 1 });
  // @ts-expect-error - `name` is not a list
  form.reorderListItem("name", { from: 0, to: 1 });
  // @ts-expect-error - no field is named `friends`
  form.reorderListItem("friends", { from: 0, to: 1 });
}

/** Compile-only: subscriptions and status checks accept only real paths. */
export function useFormSubscriptionContract(form: ProfileForm): unknown[] {
  const city: string = form.useWatchValue("address.city");
  const isPrimary: boolean = form.useWatchValue("contacts.0.isPrimary");
  // @ts-expect-error - `zip` can be null
  const zip: number = form.useWatchValue("address.zip");
  // @ts-expect-error - `address` has no `country`
  form.useWatchValue("address.country");

  form.useDirty();
  form.useDirty("address.city");
  // @ts-expect-error - `address` has no `country`
  form.useDirty("address.country");
  form.useTouched();
  form.useTouched("address.city");
  // @ts-expect-error - `address` has no `country`
  form.useTouched("address.country");
  form.isDirty("address.city");
  // @ts-expect-error - `address` has no `country`
  form.isDirty("address.country");
  form.isTouched("address.city");
  // @ts-expect-error - `address` has no `country`
  form.isTouched("address.country");
  form.isValid("address.city");
  // @ts-expect-error - `address` has no `country`
  form.isValid("address.country");
  form.isValidating("address.city");
  // @ts-expect-error - `address` has no `country`
  form.isValidating("address.country");
  return [city, isPrimary, zip];
}

/** Compile-only: single-field operations accept only real paths. */
export function useFormFieldContract(form: ProfileForm): unknown[] {
  const name: UseFieldReturnType<string> = form.getField("name");
  const isPrimary: UseFieldReturnType<boolean, "checkbox"> = form.getField(
    "contacts.0.isPrimary",
    { type: "checkbox" },
  );
  // @ts-expect-error - `nickname` can be null
  const nickname: UseFieldReturnType<string> = form.getField("nickname");
  // @ts-expect-error - no field is named `email`
  form.getField("email");

  form.setFieldError("contacts.0.email", "Taken");
  // @ts-expect-error - a contact has no `phone`
  form.setFieldError("contacts.0.phone", "Taken");
  form.clearFieldError("contacts.0.email");
  // @ts-expect-error - a contact has no `phone`
  form.clearFieldError("contacts.0.phone");
  form.resetField("contacts.0.email");
  // @ts-expect-error - a contact has no `phone`
  form.resetField("contacts.0.phone");
  form.validateField("contacts.0.email");
  // @ts-expect-error - a contact has no `phone`
  form.validateField("contacts.0.phone");
  form.focusInput("contacts.0.email", { preventScroll: true });
  // @ts-expect-error - a contact has no `phone`
  form.focusInput("contacts.0.phone");
  const emailInput: HTMLInputElement | null =
    form.getInputNode("contacts.0.email");
  // @ts-expect-error - a contact has no `phone`
  form.getInputNode("contacts.0.phone");
  return [name, isPrimary, nickname, emailInput];
}

/**
 * Compile-only: `validate` takes Mantine's cross-field validators, with the
 * form's values inferred from `initialValues`.
 */
export function useValidatorContract(): unknown {
  return useForm({
    initialValues: {
      password: "",
      confirmPassword: "",
      hasNickname: false,
      nickname: "",
    },
    validate: {
      confirmPassword: matchesField("password", "Passwords do not match"),
      nickname: when((values) => {
        // @ts-expect-error - no field is named `hasNicknames`
        return values.hasNickname || values.hasNicknames;
      }, isNotEmpty("Enter a nickname")),
    },
  });
}

function _makeProfileValues(): ProfileValues {
  return {
    name: "Ada",
    nickname: null,
    address: { city: "London", zip: null },
    contacts: [],
  };
}

function _renderProfileForm(): { current: ProfileForm } {
  return renderHook(() => {
    return useForm<ProfileValues>({ initialValues: _makeProfileValues() });
  }).result;
}

/** A name input and a live copy of the name, for a form owned elsewhere. */
function NameField({ form }: { form: ProfileForm }): JSX.Element {
  return (
    <MantineProvider>
      <TextInput label="Name" {...form.getInputProps("name")} />
      <output>{form.useWatchValue("name")}</output>
    </MantineProvider>
  );
}

describe("useForm", () => {
  it("re-renders with the new value when a nested field is written", () => {
    const result = _renderProfileForm();

    act(() => {
      result.current.setFieldValue("address.city", "Oslo");
    });

    expect(result.current.getInputProps("address.city").value).toBe("Oslo");
  });

  it("re-renders a watching component, not the form's, on each keystroke", () => {
    const onOwnerRender = vi.fn();
    const { result } = renderHook(() => {
      onOwnerRender();
      return useForm<ProfileValues>({ initialValues: _makeProfileValues() });
    });
    render(<NameField form={result.current} />);
    onOwnerRender.mockClear();

    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "Ada L" },
    });

    expect(screen.getByRole("status")).toHaveTextContent("Ada L");
    expect(onOwnerRender).not.toHaveBeenCalled();
  });

  it("returns the same intention while no value changes", () => {
    const { result, rerender } = renderHook(() => {
      return useForm<ProfileValues>({ initialValues: _makeProfileValues() });
    });
    const intention = result.current.getIntention();
    rerender();

    expect(result.current.getIntention()).toEqual(intention);
  });

  it.each<[name: string, change: (form: ProfileForm) => void]>([
    [
      "a field is written",
      (form) => {
        form.setFieldValue("name", "Grace");
      },
    ],
    [
      "a list changes",
      (form) => {
        form.insertListItem("contacts", { email: "", isPrimary: true });
      },
    ],
    [
      "the form is reset",
      (form) => {
        form.reset();
      },
    ],
  ])("begins a new intention after %s", (_name, change) => {
    const result = _renderProfileForm();
    const intention = result.current.getIntention();
    act(() => {
      change(result.current);
    });

    const nextIntention = result.current.getIntention();
    expect(nextIntention.operationId).not.toBe(intention.operationId);
    expect(nextIntention.recordId).not.toBe(intention.recordId);
  });

  it("still tells the caller's `onValuesChange` about a change", () => {
    const onValuesChange = vi.fn();
    const { result } = renderHook(() => {
      return useForm({ initialValues: { name: "Ada" }, onValuesChange });
    });
    act(() => {
      result.current.setFieldValue("name", "Grace");
    });

    expect(onValuesChange.mock.calls).toEqual([
      [{ name: "Grace" }, { name: "Ada" }],
    ]);
  });
});
