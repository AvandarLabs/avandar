import { getLetterTop } from "./letterReachHelpers";
import { TRANSFER_LAYOUT } from "./PortableWorkTransfer.constants";
import { getFirstFittingTextBox } from "./transferTextBoxHelpers";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { TransferScene } from "./getTransferSceneFromFrame";
import type { Input } from "./PortableWorkTransfer.schema";
import type { TextBox } from "./transferTextBoxHelpers";

type Options = {
  input: Input;
  frame: number;
  scene: TransferScene;
  role: ResolvedTypeStyle;
  /** Half the width of the line around a card, and of the folio's handle. */
  outlines: { card: number; handle: number };
};

/** One caption: where its text comes from, its column and its room. */
type Caption = {
  field: string[];
  text: string;
  box: TextBox;
  /** Where the next thing under the caption begins. */
  bottom: number;
};

type TextBoxes = readonly [TextBox, ...TextBox[]];

/** Everything the caption over the copies says, one after another. */
const FOLIO_CAPTIONS = ["copies", "portable", "received", "pending"] as const;

/** First baseline of the names of the tools and the owner. */
const UPPER_Y = 40;
/** First baseline of the captions over the originals and the copies. */
const LOWER_Y = 114;

const FIXED_COLUMNS: Readonly<
  Record<"source" | "destination" | "owner" | "originals", TextBoxes>
> = {
  source: [
    { x: 48, y: UPPER_Y, width: 244, fontSize: 20, maxLines: 3 },
    { x: 48, y: UPPER_Y, width: 244, fontSize: 18, maxLines: 3 },
    { x: 48, y: UPPER_Y, width: 244, fontSize: 16, maxLines: 3 },
  ],
  destination: [{ x: 492, y: UPPER_Y, width: 280, fontSize: 20, maxLines: 3 }],
  owner: [
    { x: 300, y: UPPER_Y, width: 184, fontSize: 16, maxLines: 3 },
    { x: 300, y: UPPER_Y, width: 184, fontSize: 14, maxLines: 3 },
    { x: 300, y: UPPER_Y, width: 184, fontSize: 12, maxLines: 3 },
  ],
  originals: [
    { x: 48, y: LOWER_Y, width: 232, fontSize: 16, maxLines: 4 },
    { x: 48, y: LOWER_Y, width: 232, fontSize: 14, maxLines: 4 },
    { x: 48, y: LOWER_Y, width: 232, fontSize: 12, maxLines: 4 },
  ],
};
/** Room left of the folio's caption for the owner who walks beside it. */
const OWNER_ROOM = 22;

function _getFolioCaption({
  input,
  frame,
  scene: { schedule },
}: Readonly<Options>): (typeof FOLIO_CAPTIONS)[number] {
  if (frame < schedule.travel.from) {
    return "copies";
  }
  if (input.transferState === "accepted") {
    return frame < schedule.release.from ? "portable" : "received";
  }
  return frame < schedule.open.from ? "portable" : "pending";
}

function _getFolioCaptionBox(x: number): TextBox {
  return { x, y: LOWER_Y, width: 264, fontSize: 16, maxLines: 4 };
}

/** The captions of the originals and of the copies, over what they name. */
function _getLowerCaptions(options: Readonly<Options>): [Caption, Caption] {
  const { input, scene, role, outlines } = options;
  const { row, folio, stackX } = TRANSFER_LAYOUT;
  const { labels } = input;
  const cards = row.top - outlines.card;
  const handle = folio.top - folio.handleHeight - outlines.handle;
  const caption = _getFolioCaption(options);
  const isOverStack = caption === "received";
  const boxes = FIXED_COLUMNS.originals;
  const text = labels.originals;
  return [
    {
      field: ["labels", "originals"],
      text,
      box: getFirstFittingTextBox({ text, role, boxes }),
      bottom: cards,
    },
    {
      field: ["labels", caption],
      text: labels[caption],
      box: _getFolioCaptionBox(
        isOverStack ? stackX : scene.folioX + OWNER_ROOM,
      ),
      bottom: isOverStack ? cards : handle,
    },
  ];
}

/**
 * Where the lower captions begin. The tallest of everything they ever say
 * counts, so the upper row stands still while the wording under it changes.
 */
function _getLowerTop({
  originals,
  labels,
  role,
}: Readonly<{
  originals: Caption;
  labels: Input["labels"];
  role: ResolvedTypeStyle;
}>): number {
  const box = _getFolioCaptionBox(TRANSFER_LAYOUT.stackX);
  return Math.min(
    getLetterTop({ text: originals.text, role, box: originals.box }),
    ...FOLIO_CAPTIONS.map((name) => {
      return getLetterTop({ text: labels[name], role, box });
    }),
  );
}

/**
 * Every caption of one frame. The names of the tools, the owner and the
 * originals stay where they are. The caption of the copies stays with them:
 * over the folio on its way, then over the unloaded stack.
 */
export function getTransferCaptions(options: Readonly<Options>): Caption[] {
  const { input, role } = options;
  const { tools, labels, ownerLabel } = input;
  const [originals, copies] = _getLowerCaptions(options);
  const bottom = _getLowerTop({ originals, labels, role });
  const getUpper = ({
    boxes,
    ...caption
  }: Pick<Caption, "field" | "text"> & { boxes: TextBoxes }): Caption => {
    const box = getFirstFittingTextBox({ text: caption.text, role, boxes });
    return { ...caption, box, bottom };
  };
  const { source, destination, owner } = FIXED_COLUMNS;
  return [
    getUpper({
      field: ["tools", "source"],
      text: tools.source,
      boxes: source,
    }),
    getUpper({
      field: ["tools", "destination"],
      text: tools.destination,
      boxes: destination,
    }),
    originals,
    copies,
    {
      field: ["labels", "example"],
      text: labels.example,
      box: { x: 48, y: 580, width: 864, fontSize: 14, maxLines: 1 },
      bottom: 600,
    },
    getUpper({ field: ["ownerLabel"], text: ownerLabel, boxes: owner }),
  ];
}
