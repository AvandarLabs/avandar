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

/** Builds the ordered storage equation and separate request quantities. */
function _createAquiferBudgetTerms({
  input,
  copy,
  aquifer,
  flows,
  final,
}: Readonly<CreateAquiferBudgetTermsOptions>): AquiferBudgetTermData[] {
  return [
    _createTerm(
      copy,
      "initial",
      undefined,
      ["aquifer", "initialM3"],
      aquifer.initialM3,
    ),
    _createFlowTerm(copy, flows, "recharge", "rechargeM3", 1),
    _createFlowTerm(
      copy,
      flows,
      "naturalOutflow",
      "naturalOutflowM3",
      3,
      "natural",
    ),
    _createFlowTerm(copy, flows, "approved", "approvedWithdrawalM3", 2),
    _createTerm(copy, "final", undefined, ["flows"], final),
    _createFlowTerm(copy, flows, "requested", "requestedWithdrawalM3"),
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

function _createTerm(
  copy: Readonly<Input["copy"]>,
  labelField: keyof Input["copy"],
  number: number | undefined,
  valuePath: string[],
  value: number,
  owner: string = labelField,
): AquiferBudgetTermData {
  return {
    owner,
    labelField,
    label: copy[labelField],
    number,
    valuePath,
    value,
  };
}

function _createFlowTerm(
  copy: Readonly<Input["copy"]>,
  flows: Readonly<Input["flows"]>,
  labelField: keyof Input["copy"],
  valueField: keyof Input["flows"],
  number?: number,
  owner?: string,
): AquiferBudgetTermData {
  return _createTerm(
    copy,
    labelField,
    number,
    ["flows", valueField],
    flows[valueField],
    owner,
  );
}
