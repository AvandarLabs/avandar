import { AquiferBudgetTerms } from "./AquiferBudgetTerms/AquiferBudgetTerms";
import type { Input } from "./AquiferAllocationBalance.schema";
import type { ReactNode } from "react";

/** Input identities and values for one authored budget term. */
export type AquiferBudgetTermData = {
  owner: string;
  labelField: keyof Input["copy"];
  valuePath: string[];
  number: number | undefined;
  label: string;
  value: number;
};

/** Inputs for AquiferBudget. */
type Props = { input: Input };

type CreateUnallocatedBudgetTermsOptions = {
  input: Input;
  copy: Input["copy"];
  flows: Input["flows"];
};

type CreateAquiferBudgetTermsOptions = {
  input: Input;
  copy: Input["copy"];
  aquifer: Input["aquifer"];
  flows: Input["flows"];
  final: number;
};

type CreateTermOptions = Pick<
  AquiferBudgetTermData,
  "labelField" | "valuePath" | "value"
> & {
  copy: Readonly<Input["copy"]>;
  number?: number;
  owner?: string;
};

type CreateFlowTermOptions = Omit<CreateTermOptions, "valuePath" | "value"> & {
  flows: Readonly<Input["flows"]>;
  valueField: keyof Input["flows"];
};

function _createTerm({
  copy,
  labelField,
  number,
  valuePath,
  value,
  owner = labelField,
}: Readonly<CreateTermOptions>): AquiferBudgetTermData {
  return {
    owner,
    labelField,
    label: copy[labelField],
    number,
    valuePath,
    value,
  };
}

function _createFlowTerm({
  flows,
  valueField,
  ...term
}: Readonly<CreateFlowTermOptions>): AquiferBudgetTermData {
  return _createTerm({
    ...term,
    valuePath: ["flows", valueField],
    value: flows[valueField],
  });
}

/** Retains unallocated request terms only when the authored option is shown. */
function _createUnallocatedBudgetTerms({
  input,
  copy,
  flows,
}: Readonly<CreateUnallocatedBudgetTermsOptions>): AquiferBudgetTermData[] {
  return input.showUnallocatedRequest
    ? [
        {
          owner: "unallocated",
          labelField: "unallocated",
          valuePath: ["flows"],
          number: 4,
          label: copy.unallocated,
          value: flows.requestedWithdrawalM3 - flows.approvedWithdrawalM3,
        },
      ]
    : [];
}

function _createStorageFlowTerms({
  copy,
  flows,
}: Readonly<Pick<Input, "copy" | "flows">>): AquiferBudgetTermData[] {
  return [
    _createFlowTerm({
      copy,
      flows,
      labelField: "recharge",
      valueField: "rechargeM3",
      number: 1,
    }),
    _createFlowTerm({
      copy,
      flows,
      labelField: "naturalOutflow",
      valueField: "naturalOutflowM3",
      number: 3,
      owner: "natural",
    }),
    _createFlowTerm({
      copy,
      flows,
      labelField: "approved",
      valueField: "approvedWithdrawalM3",
      number: 2,
    }),
  ];
}

/** Builds the ordered storage equation and separate request quantities. */
function _createAquiferBudgetTerms({
  input,
  copy,
  aquifer,
  flows,
  final,
}: Readonly<CreateAquiferBudgetTermsOptions>): AquiferBudgetTermData[] {
  return [
    _createTerm({
      copy,
      labelField: "initial",
      valuePath: ["aquifer", "initialM3"],
      value: aquifer.initialM3,
    }),
    ..._createStorageFlowTerms({ copy, flows }),
    _createTerm({
      copy,
      labelField: "final",
      valuePath: ["flows"],
      value: final,
    }),
    _createFlowTerm({
      copy,
      flows,
      labelField: "requested",
      valueField: "requestedWithdrawalM3",
    }),
    ..._createUnallocatedBudgetTerms({ input, copy, flows }),
  ];
}

/**
 * Request and unallocated demand are retained separately from the storage
 * equation.
 */
export function AquiferBudget({ input }: Readonly<Props>): ReactNode {
  const { copy, aquifer, flows } = input;
  const final =
    aquifer.initialM3 +
    flows.rechargeM3 -
    flows.naturalOutflowM3 -
    flows.approvedWithdrawalM3;
  const terms = _createAquiferBudgetTerms({
    input,
    copy,
    aquifer,
    flows,
    final,
  });
  return (
    <g>
      <AquiferBudgetTerms terms={terms} />
    </g>
  );
}
