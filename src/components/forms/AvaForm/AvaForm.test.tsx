import { describe, expect, it, vi } from "vitest";
import { AvaForm } from "@/components/forms/AvaForm/AvaForm";
import { fireEvent, render, screen, waitFor } from "@/test-utils";
import type {
  AvaFieldsForm,
  AvaFormRef,
} from "@/components/forms/AvaForm/AvaForm.types";
import type { FormType } from "@avandar/ui/hooks";
import type { Expect, IsEqual } from "@avandar/utils";

type SignupValues = { fullName: string; nickname: string | null };

type IsAssignable<Source, Target> = [Source] extends [Target] ? true : false;

/** Type-level assertions: each fails to compile if AvaForm loses a type. */
export type AvaFormTypeTests = [
  // A caller holding the ref gets the full form, with typed paths and values.
  Expect<
    IsEqual<
      ReturnType<AvaFormRef<SignupValues>["getForm"]>,
      FormType<SignupValues>
    >
  >,

  // AvaForm casts its form to the one its inputs get. The cast is only sound
  // if a real form already is one, for every field and no other key.
  Expect<
    IsAssignable<FormType<SignupValues>, AvaFieldsForm<keyof SignupValues>>
  >,
  Expect<
    IsEqual<
      IsAssignable<FormType<SignupValues>, AvaFieldsForm<"lastName">>,
      false
    >
  >,
];

/**
 * Compile-only: AvaForm's inputs can only name their form's fields, and can
 * only write the value their kind of field holds.
 */
export function writeAvaFields(options: {
  anyForm: AvaFieldsForm<"fullName" | "role">;
  textForm: AvaFieldsForm<"fullName", string>;
  selectForm: AvaFieldsForm<"role", "viewer" | "editor" | null>;
}): void {
  const { anyForm, textForm, selectForm } = options;
  // @ts-expect-error - nothing can be written before the field's type is known
  anyForm.setFieldValue("fullName", "Ada");

  textForm.setFieldValue("fullName", "Ada");
  // @ts-expect-error - a text field cannot hold `null`
  textForm.setFieldValue("fullName", null);
  // @ts-expect-error - no field is named `lastName`
  textForm.setFieldValue("lastName", "Lovelace");
  // @ts-expect-error - no field is named `lastName`
  textForm.getInputProps("lastName");

  selectForm.setFieldValue("role", null);
  // @ts-expect-error - `owner` is not an option
  selectForm.setFieldValue("role", "owner");
}

/**
 * Compile-only: AvaForm infers its submitted values from `fields`, and only
 * renders fields that `fields` declares.
 */
export function renderTypedAvaForm(): JSX.Element {
  const fullName = {
    key: "fullName",
    type: "text" as const,
    initialValue: "",
  };
  return (
    <>
      <AvaForm
        fields={{ fullName }}
        formElements={["fullName"]}
        onSubmit={(values) => {
          const submittedName: string = values.fullName;
          // @ts-expect-error - `fullName` is a string
          const submittedNumber: number = values.fullName;
          // @ts-expect-error - no field is named `lastName`
          return [submittedName, submittedNumber, values.lastName];
        }}
      />
      {/* @ts-expect-error - no field is named `lastName` */}
      <AvaForm fields={{ fullName }} formElements={["lastName"]} />
    </>
  );
}

function expectAnyEvent() {
  return expect.objectContaining({
    currentTarget: expect.any(Object),
  });
}

describe("AvaForm", () => {
  it("renders text input props and intro/outro content", () => {
    const onSubmit = vi.fn();
    render(
      <AvaForm
        introContent="Intro text"
        outroContent={<span>Outro text</span>}
        fields={{
          fullName: {
            key: "fullName",
            type: "text",
            initialValue: "Ada Lovelace",
            description: "Your legal name",
            label: "Full Name",
            required: true,
            disabled: true,
            autoComplete: "name",
            name: "full-name",
          },
        }}
        formElements={["fullName"]}
        onSubmit={onSubmit}
      />,
    );

    const input = screen.getByLabelText("Full Name *");
    expect(input).toHaveValue("Ada Lovelace");
    expect(input).toBeDisabled();
    expect(input).toBeRequired();
    expect(input).toHaveAttribute("name", "full-name");
    expect(input).toHaveAttribute("autocomplete", "name");
    expect(screen.getByText("Your legal name")).toBeInTheDocument();
    expect(screen.getByText("Intro text")).toBeInTheDocument();
    expect(screen.getByText("Outro text")).toBeInTheDocument();
  });

  it("applies semantic defaults for email fields and validates addresses", async () => {
    const onSubmit = vi.fn();
    render(
      <AvaForm
        fields={{
          contactEmail: {
            key: "contactEmail",
            type: "text",
            initialValue: "",
            semanticType: "email",
          },
        }}
        formElements={["contactEmail"]}
        onSubmit={onSubmit}
      />,
    );
    const emailInput = screen.getByLabelText("Contact Email");

    expect(emailInput).toHaveAttribute("name", "contactEmail");
    expect(emailInput).toHaveAttribute("autocomplete", "email");

    fireEvent.change(emailInput, { target: { value: "not-an-email" } });
    fireEvent.click(screen.getByRole("button", { name: /submit/i }));

    expect(
      await screen.findByText("Invalid email address"),
    ).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();

    fireEvent.change(emailInput, {
      target: { value: "user@example.com" },
    });
    fireEvent.click(screen.getByRole("button", { name: /submit/i }));

    await waitFor(() => {
      return expect(onSubmit).toHaveBeenCalledWith(
        {
          contactEmail: "user@example.com",
        },
        expectAnyEvent(),
      );
    });
  });

  it("runs custom validation functions before submitting", async () => {
    const onSubmit = vi.fn();
    const validateFn = vi.fn((value: string) => {
      return value.length < 3 ? "Too short" : undefined;
    });

    render(
      <AvaForm
        fields={{
          username: {
            key: "username",
            type: "text",
            initialValue: "ab",
            label: "Username",
            validateFn,
          },
        }}
        formElements={["username"]}
        onSubmit={onSubmit}
      />,
    );

    const usernameInput = screen.getByLabelText("Username");
    fireEvent.click(screen.getByRole("button", { name: /submit/i }));

    expect(await screen.findByText("Too short")).toBeInTheDocument();
    expect(validateFn).toHaveBeenCalledWith(
      "ab",
      { username: "ab" },
      "username",
    );
    expect(onSubmit).not.toHaveBeenCalled();

    fireEvent.change(usernameInput, { target: { value: "valid-name" } });
    fireEvent.click(screen.getByRole("button", { name: /submit/i }));

    await waitFor(() => {
      return expect(onSubmit).toHaveBeenCalledWith(
        {
          username: "valid-name",
        },
        expectAnyEvent(),
      );
    });
    expect(validateFn).toHaveBeenCalledWith(
      "valid-name",
      {
        username: "valid-name",
      },
      "username",
    );
  });

  it("syncs values from another field until the target is touched", async () => {
    const sourceLabel = "First Name";
    const targetLabel = "Display Name";

    render(
      <AvaForm
        fields={{
          firstName: {
            key: "firstName",
            type: "text",
            initialValue: "",
            label: "First Name",
          },
          displayName: {
            key: "displayName",
            type: "text",
            initialValue: "",
            label: "Display Name",
            syncWhileUntouched: {
              syncFrom: "firstName",
            },
          },
        }}
        formElements={["firstName", "displayName"]}
        onSubmit={() => {}}
      />,
    );

    const source = screen.getByLabelText(sourceLabel);
    fireEvent.change(source, { target: { value: "Ada" } });

    await waitFor(() => {
      return expect(screen.getByLabelText(targetLabel)).toHaveValue("Ada");
    });

    const target = screen.getByLabelText(targetLabel);
    fireEvent.focus(target);
    fireEvent.change(target, { target: { value: "Ada L." } });
    fireEvent.change(source, { target: { value: "Ada Lovelace" } });

    await waitFor(() => {
      return expect(screen.getByLabelText(targetLabel)).toHaveValue("Ada L.");
    });
  });

  it("applies transforms when syncing values", async () => {
    render(
      <AvaForm
        fields={{
          workspaceName: {
            key: "workspaceName",
            type: "text",
            initialValue: "",
          },
          workspaceSlug: {
            key: "workspaceSlug",
            type: "text",
            initialValue: "",
            syncWhileUntouched: {
              syncFrom: "workspaceName",
              transform: (value: string) => {
                // slugifies the workspace name
                return value.trim().toLowerCase().replace(/\s+/g, "-");
              },
            },
          },
        }}
        formElements={["workspaceName", "workspaceSlug"]}
        onSubmit={() => {}}
      />,
    );

    fireEvent.change(screen.getByLabelText("Workspace Name"), {
      target: { value: "My New Workspace" },
    });

    await waitFor(() => {
      return expect(screen.getByLabelText("Workspace Slug")).toHaveValue(
        "my-new-workspace",
      );
    });
  });

  it("updates a text field's status props when the field schema changes", () => {
    const renderWithStatus = (status: "checking" | "taken") => {
      return (
        <AvaForm
          fields={{
            username: {
              key: "username",
              type: "text",
              initialValue: "ada",
              label: "Username",
              rightSection:
                status === "checking" ? (
                  <span>Checking</span>
                ) : (
                  <span>Taken icon</span>
                ),
              error: status === "taken" ? "That name is taken" : undefined,
            },
          }}
          formElements={["username"]}
        />
      );
    };

    const { rerender } = render(renderWithStatus("checking"));
    expect(screen.getByText("Checking")).toBeInTheDocument();
    expect(screen.getByLabelText("Username")).not.toHaveAttribute(
      "aria-invalid",
      "true",
    );

    rerender(renderWithStatus("taken"));
    expect(screen.queryByText("Checking")).not.toBeInTheDocument();
    expect(screen.getByText("Taken icon")).toBeInTheDocument();
    expect(screen.getByText("That name is taken")).toBeInTheDocument();
    expect(screen.getByLabelText("Username")).toHaveAttribute(
      "aria-invalid",
      "true",
    );
  });

  it("keeps validation errors when no error prop is given", async () => {
    render(
      <AvaForm
        fields={{
          username: {
            key: "username",
            type: "text",
            initialValue: "ab",
            label: "Username",
            error: undefined,
            validateFn: (value: string) => {
              return value.length < 3 ? "Too short" : undefined;
            },
          },
        }}
        formElements={["username"]}
        onSubmit={() => {}}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /submit/i }));
    expect(await screen.findByText("Too short")).toBeInTheDocument();
  });
});
