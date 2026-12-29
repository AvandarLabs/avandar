import { register } from "node:module";

/**
 * A `TransitionSeries` that draws its transitions. Like Remotion's, it wraps a
 * beat in the presentation of the transition on each side of it for the beat's
 * whole length, so the clip a transition leaves behind is part of the markup.
 * The shared test hooks mount both beats without their presentations.
 */
const TRANSITIONS_STUB = `
import React from ${JSON.stringify(import.meta.resolve("react"))};
export * from ${JSON.stringify(import.meta.resolve("@remotion/transitions"))};
const FrameOffset = (globalThis.__testFrameOffset ??= React.createContext(0));
const FPS = { fps: 30 };
const Sequence = () => null;
const Transition = () => null;
const flatten = (children) =>
  React.Children.toArray(children).flatMap((child) =>
    child.type === React.Fragment ? flatten(child.props.children) : [child],
  );
const present = ({ transition, direction, frame, children }) => {
  if (transition?.type !== Transition) {
    return children;
  }
  const { timing, presentation } = transition.props;
  return React.createElement(
    presentation.component,
    {
      passedProps: presentation.props,
      presentationDirection: direction,
      presentationProgress: timing.getProgress({ frame, ...FPS }),
      presentationDurationInFrames: timing.getDurationInFrames(FPS),
    },
    children,
  );
};
const Series = ({ children }) => {
  const offset = React.useContext(FrameOffset);
  const frame = globalThis.__testFrame - offset;
  const items = flatten(children);
  let cursor = 0;
  const mounted = items.flatMap((child, index) => {
    if (child.type === Transition) {
      cursor -= child.props.timing.getDurationInFrames(FPS);
      return [];
    }
    const start = cursor;
    cursor += child.props.durationInFrames;
    if (frame < start || frame >= cursor) {
      return [];
    }
    const next = items[index + 1];
    const departsAt =
      next?.type === Transition
        ? cursor - next.props.timing.getDurationInFrames(FPS)
        : cursor;
    const entering = present({
      transition: items[index - 1],
      direction: "entering",
      frame: frame - start,
      children: child.props.children,
    });
    return [
      React.createElement(
        FrameOffset.Provider,
        { key: index, value: offset + start },
        present({
          transition: next,
          direction: "exiting",
          frame: frame - departsAt,
          children: entering,
        }),
      ),
    ];
  });
  return React.createElement(React.Fragment, null, mounted);
};
export const TransitionSeries = Object.assign(Series, { Sequence, Transition });
`;
const HOOKS = `
const STUB_URL = ${JSON.stringify(
  `data:text/javascript,${encodeURIComponent(TRANSITIONS_STUB)}`,
)};
export async function resolve(specifier, context, nextResolve) {
  const parent = context.parentURL ?? "";
  const isAppSource =
    parent.startsWith("file:") && !parent.includes("/node_modules/");
  return specifier === "@remotion/transitions" && isAppSource
    ? { url: STUB_URL, shortCircuit: true }
    : nextResolve(specifier, context);
}`;
/**
 * Registers the hook. Import this module right after
 * `registerRemotionTestHooks` and before any composition, because the hook
 * registered last answers first.
 */
register(`data:text/javascript,${encodeURIComponent(HOOKS)}`);
