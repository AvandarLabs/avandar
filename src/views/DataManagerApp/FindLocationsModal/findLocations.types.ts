import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type { DatasetColumn } from "$/models/datasets/DatasetColumn/DatasetColumn";
import type { DatasetGeocodingBinding } from "$/models/datasets/DatasetGeocodingBinding/DatasetGeocodingBinding";
import type { BackgroundJob } from "$/models/jobs/BackgroundJob/BackgroundJob";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { JobTicket } from "$/ServerApiClient/jobs/JobSession/JobSession";
import type { GeocodeChain } from "$/utils/geocoding/geocoding.types";
import type { GeocodeChainsRefusal } from "$/utils/geocoding/getRefusalFromGeocodeChains/getRefusalFromGeocodeChains";
import type {
  ExpectedGeocodeBinding,
  StartGeocodeDatasetOptions,
} from "@/clients/jobs/BackgroundJobClient/BackgroundJobClient";
import type { CatalogQuery } from "@/clients/qetl/QueryMediator/CatalogReads/CatalogReads";
import type {
  CollectAddressChainsOptions,
  CollectAddressChainsResult,
} from "@/clients/qetl/QueryMediator/QueryMediator.types";
import type { GeocodeCandidate } from "@sbfn/geocode/GeocoderProvider.types";

/** The four pages of the flow, in the order the stepper shows them. */
export type FindLocationsStep =
  | "chooseAddress"
  | "checkAndAgree"
  | "preview"
  | "run";

/** Where the flow opens: the address choice, or straight at the agreement. */
export type FindLocationsInitialStep = "setup" | "confirm";

/** The address settings being chosen. Nothing is saved until agreement. */
export type AddressSettingsDraft = {
  /** Most specific first. One to six. */
  addressColumnIds: readonly DatasetColumn.Id[];

  /** Two lowercase letters, or `undefined` until chosen. */
  countryCode: string | undefined;

  /** Two lowercase letters. */
  language: string;
};

/** The saved address settings the flow reads. */
export type SavedAddressSettings = DatasetGeocodingBinding.T;
/** Snapshot from the successful save tied to this explicit agreement. */
export type AgreedRunSummary = RunSummary & {
  /** From `beginAgreement` of `useFindLocationsSteps`, new on each press. */
  agreementId: string;
  expectedBinding: ExpectedGeocodeBinding;

  /**
   * The services of the session the person agreed in. Act on the agreement
   * only through these. Once the window holds others, the agreement has
   * ended, even for the same person.
   */
  services: FindLocationsServices;
};

/**
 * The session and the access to the dataset that a window opened with, which
 * every agreement made in it belongs to. Both can end while a run is being
 * started, so compare it with what is live before acting on that run. It
 * stays in memory only.
 */
export type LocationsRunOwner = Readonly<{
  ticket: Readonly<JobTicket>;
  workspaceId: Workspace.Id;
  datasetId: Dataset.Id;

  /** From `LocationReadScopeGuard.getToken` for the workspace and dataset. */
  accessToken: string;
}>;

/**
 * Called with the run's ID once a run has started. The window also says whose
 * run it is. That is not always the session the window was first opened in,
 * because a person can start over in the same window.
 */
export type OnLocationsRunStarted = (
  jobId: BackgroundJob.Id,
  owner?: LocationsRunOwner,
) => void;

/** A workspace's lookups this calendar month. */
export type LookupAllowance = {
  monthlyAllowance: number;
  usedThisMonth: number;
  remaining: number;
};

/** What a run would send, counted on the "Check and agree" page. */
export type RunSummary = {
  /** The country and language the addresses were counted and agreed for. */
  countryCode: string;
  language: string;

  /** At most one run's worth, in the collecting read's order. */
  chains: readonly GeocodeChain[];

  /**
   * Why none of `chains` may be sent, or undefined when they all may. One
   * bad address refuses the whole selection, so nobody can agree to it.
   */
  chainsRefusal: GeocodeChainsRefusal | undefined;
  rowCountByAddressKey: Readonly<Record<string, number>>;
  rowCount: number;
  distinctAddressCount: number;
  alreadyFoundCount: number;

  /** Every address still to find, which can be more than `chains`. */
  addressesToFindCount: number;

  /** Distinct first-lookup texts across `chains`. */
  lookupsNeededCount: number;
  remainingLookups: number;

  /** True when saving the draft discards the dataset's found locations. */
  isChangingAddress: boolean;
};

/**
 * Every call the flow makes outside its own state. The modal passes the
 * app's implementation, and tests pass fakes so they can see each call.
 */
export type FindLocationsServices = {
  getDatasetColumns: (options: {
    datasetId: Dataset.Id;
  }) => Promise<readonly DatasetColumn.T[]>;

  /**
   * The cached read of the dataset's saved address settings, for `useQuery`.
   * Holds `null` when nothing is saved. The app passes
   * `CatalogReads.getGeocodingBindingQuery`, so the flow shares one cache
   * entry with the query engine.
   */
  getSavedSettingsQuery: (
    datasetId: Dataset.Id,
  ) => CatalogQuery<SavedAddressSettings | null>;
  /** Reads past every cache and gives undefined when nothing is saved. */
  readSavedSettings: () => Promise<SavedAddressSettings | undefined>;
  getAllowance: (options: {
    workspaceId: Workspace.Id;
  }) => Promise<LookupAllowance>;

  /** The session checks workspace membership, so `workspaceId` is required. */
  collectAddressChains: (
    options: CollectAddressChainsOptions & { workspaceId: Workspace.Id },
  ) => Promise<CollectAddressChainsResult>;
  saveSettings: (options: {
    datasetId: Dataset.Id;
    addressColumnIds: readonly DatasetColumn.Id[];
    countryCode: string;
    language: string;
  }) => Promise<SavedAddressSettings>;
  searchAddress: (options: {
    signal?: AbortSignal;
    text: string;
    countryCode: string;
    language: string;
  }) => Promise<readonly GeocodeCandidate[]>;
  startRun: (options: StartGeocodeDatasetOptions) => Promise<BackgroundJob.Id>;

  /** Must send nothing once `signal` aborts. */
  wake: (options: { signal: AbortSignal }) => Promise<void>;
  cancelRun: (options: { jobId: BackgroundJob.Id }) => Promise<void>;

  /** Must send nothing once `signal` aborts. */
  isRunCancelled: (options: {
    jobId: BackgroundJob.Id;
    signal: AbortSignal;
  }) => Promise<boolean>;

  /**
   * Whether the person who opened the window is still the one signed in,
   * even after the window closed. Check it before reporting a run that took
   * a while to start, so nobody is shown another person's run.
   */
  isOwnerCurrent: () => boolean;
  recordConsent: (options: {
    workspaceId: Workspace.Id;
    userId: string;
    addressCount: number;
  }) => Promise<void>;
  refreshLocatedDataset: () => Promise<void>;

  /**
   * Reads the person's running jobs again. Must reject when they could not be
   * read, because resolving lets the person start another run. Must send
   * nothing once `signal` aborts.
   */
  refreshRunningJobs: (options: { signal: AbortSignal }) => Promise<void>;
};
