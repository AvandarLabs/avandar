/**
 * Regression tests for composition viewer concurrency and theme identity:
 * theme typography signatures vs film font signatures, captions/appearance
 * monotonic revision bumps, and stale-preview labeling on invalid drafts.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { advanceCompositionRequestRevision } from "../../continuity/gallery/CompositionViewer/useCompositionTheme/advanceCompositionRequestRevision";
import { buildCompositionThemeState } from "../../continuity/gallery/CompositionViewer/useCompositionTheme/buildCompositionThemeState";
import { VideoThemeSnapshots } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { FontFitStatus } from "../FontFitStatus/FontFitStatus";
import type { ReceivedThemeAcknowledgement } from "../../continuity/gallery/CompositionViewer/ThemeExportState/ThemeExportState";
import type { PlayerReplies } from "../../continuity/gallery/CompositionViewer/useCompositionTheme/useCompositionTheme.types";

const NOOP_RETRY = (): void => {};
const TRIGGER_CAPTIONS_OFF = JSON.stringify([
  "shared-object-handoff",
  '{"themeId":"classic"}',
  '{"captions":false}',
  0,
]);
const TRIGGER_CAPTIONS_ON = JSON.stringify([
  "shared-object-handoff",
  '{"themeId":"classic"}',
  '{"captions":true}',
  0,
]);

type AcknowledgedRepliesOptions = {
  id: string;
  requestKey: string;
  themeHash: string;
  filmFontSignature: string;
};

function _makeAcknowledgedReplies(
  options: Readonly<AcknowledgedRepliesOptions>,
): PlayerReplies {
  const { id, requestKey, themeHash, filmFontSignature } = options;
  const initial = FontFitStatus.createDraftPreviewState({
    requestKey,
    themeHash,
  });
  const previewState = FontFitStatus.receiveDraftReply({
    state: initial,
    reply: {
      requestKey,
      themeHash,
      filmFontSignature,
      fitOk: true,
      fontsReady: true,
    },
  });
  const acknowledgement: ReceivedThemeAcknowledgement = {
    hash: themeHash,
    issues: [],
    requestKey,
    filmFontSignature,
    fitOk: true,
    fontsReady: true,
  };
  return {
    id,
    previewState,
    currentAcknowledgement: acknowledgement,
    paths: [],
  };
}

test("snapshot with expectedTypographySignature enables export without deadlocking", () => {
  const baseResolved = VideoThemeSnapshots.toResolvedTheme({
    snapshot: { themeId: "classic", documents: [], patches: [] },
    overrideIds: ["shared-object-handoff"],
  });
  const verified = VideoThemeSnapshots.toResolvedTheme({
    snapshot: {
      themeId: "classic",
      documents: [],
      patches: [],
      expectedTypographySignature: baseResolved.typographySignature,
    },
    overrideIds: ["shared-object-handoff"],
  });
  const replies = _makeAcknowledgedReplies({
    id: "shared-object-handoff",
    requestKey: "shared-object-handoff:r1:hash:0",
    themeHash: verified.hash,
    filmFontSignature: "film-level-signature-distinct-from-theme",
  });
  const state = buildCompositionThemeState({
    isScene: false,
    hasDraftIssues: false,
    expectedHash: verified.hash,
    requestKey: "shared-object-handoff:r1:hash:0",
    isTimedOut: false,
    replies,
    retry: NOOP_RETRY,
  });
  assert.deepEqual(state.exportState, { kind: "ready" });
  assert.equal(state.isPreviewStale, false);
  assert.equal(
    state.acknowledgedIdentity?.filmFontSignature,
    "film-level-signature-distinct-from-theme",
  );
});

test("advanceCompositionRequestRevision preserves unchanged triggers and increments when captions toggle", () => {
  const unchanged = advanceCompositionRequestRevision({
    current: { triggerKey: TRIGGER_CAPTIONS_OFF, revision: 1 },
    triggerKey: TRIGGER_CAPTIONS_OFF,
  });
  assert.equal(unchanged.revision, 1);
  const toggled = advanceCompositionRequestRevision({
    current: unchanged,
    triggerKey: TRIGGER_CAPTIONS_ON,
  });
  assert.equal(toggled.revision, 2);
});

test("advancing composition revision blocks download and marks preview stale until acknowledged", () => {
  const readyReplies = _makeAcknowledgedReplies({
    id: "shared-object-handoff",
    requestKey: "shared-object-handoff:r1:hashA:0",
    themeHash: "hashA",
    filmFontSignature: "sig-no-captions",
  });
  const advancedReplies = {
    ...readyReplies,
    previewState: FontFitStatus.advanceDraftRevision({
      state: readyReplies.previewState,
      revision: {
        requestKey: "shared-object-handoff:r2:hashA:0",
        themeHash: "hashA",
      },
    }),
    currentAcknowledgement: undefined,
  };
  const pendingState = buildCompositionThemeState({
    isScene: false,
    hasDraftIssues: false,
    expectedHash: "hashA",
    requestKey: "shared-object-handoff:r2:hashA:0",
    isTimedOut: false,
    replies: advancedReplies,
    retry: NOOP_RETRY,
  });
  assert.deepEqual(pendingState.exportState, { kind: "pending" });
  assert.equal(pendingState.isPreviewStale, true);
  assert.equal(pendingState.acknowledgedIdentity, undefined);
});

test("capability-invalid draft marks previously valid composition preview stale while refusing export", () => {
  const replies = _makeAcknowledgedReplies({
    id: "shared-object-handoff",
    requestKey: "shared-object-handoff:r1:hashA:0",
    themeHash: "hashA",
    filmFontSignature: "sigA",
  });
  const state = buildCompositionThemeState({
    isScene: false,
    hasDraftIssues: true,
    expectedHash: "hashA",
    requestKey: "shared-object-handoff:r1:hashA:0",
    isTimedOut: false,
    replies,
    retry: NOOP_RETRY,
  });
  assert.deepEqual(state.exportState, {
    kind: "refused",
    reason: "draft-issues",
  });
  assert.equal(state.isPreviewStale, true);
  assert.equal(state.acknowledgedIdentity, undefined);
});
