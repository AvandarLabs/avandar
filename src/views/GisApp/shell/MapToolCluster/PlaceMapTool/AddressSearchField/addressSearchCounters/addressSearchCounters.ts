type AddressAction = "submit" | "retry" | "pick";

/** Interaction counts local to one address search field. */
export type AddressSearchCounters = {
  /** Records one accepted user action. */
  recordAddressAction: (action: AddressAction) => void;
  /** Returns an immutable snapshot of the current totals. */
  readAddressCounts: () => Readonly<Record<AddressAction, number>>;
};

/** Creates a field's in-memory counters for accepted address search actions. */
export function createAddressSearchCounters(): AddressSearchCounters {
  const counts = { submit: 0, retry: 0, pick: 0 };
  return {
    recordAddressAction: (action) => {
      counts[action]++;
    },
    readAddressCounts: () => {
      return Object.freeze({ ...counts });
    },
  };
}
