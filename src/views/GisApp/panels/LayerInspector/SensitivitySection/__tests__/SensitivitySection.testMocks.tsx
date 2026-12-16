import type { ReactNode } from "react";

type NumberInputMockProps = {
  label: string;
  onChange: (value: string | number) => void;
  suffix?: string;
  value: number;
};

type SelectOption = {
  label: string;
  value: string;
  disabled?: boolean;
};

type SelectMockProps = {
  data: readonly SelectOption[];
  description?: ReactNode;
  label: string;
  onChange: (value: string | null) => void;
};

function _renderNumberInput({
  label,
  onChange,
  suffix,
  value,
}: NumberInputMockProps): ReactNode {
  return (
    <label>
      {label}
      <input
        aria-label={label}
        type="number"
        value={value}
        onChange={(event) => {
          const parsed = event.currentTarget.valueAsNumber;
          if (Number.isFinite(parsed)) {
            onChange(parsed);
          }
        }}
      />
      {suffix}
    </label>
  );
}

function _renderSelect({
  data,
  description,
  label,
  onChange,
}: SelectMockProps): ReactNode {
  return (
    <div>
      <span>{label}</span>
      {description ? <p>{description}</p> : null}
      {data.map((option) => {
        return (
          <button
            key={option.value}
            type="button"
            disabled={option.disabled}
            onClick={() => {
              onChange(option.value);
            }}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

/** Builds lightweight Mantine NumberInput and Select stand-ins for tests. */
export function createSensitivityMantineMock(
  actual: typeof import("@mantine/core"),
): Record<string, unknown> {
  return {
    ...actual,
    NumberInput: Object.assign(_renderNumberInput, {
      extend: actual.NumberInput.extend,
    }),
    Select: Object.assign(_renderSelect, {
      extend: actual.Select.extend,
    }),
  };
}
