import { _OutgoingShotLayer } from "./_OutgoingShotLayer";
import { _ShotLayer } from "./_ShotLayer";
import type { StoryFilmShared } from "./StoryFilmShared/StoryFilmShared";
import type { Props as StoryFilmSharedProps } from "./StoryFilmShared/StoryFilmShared.types";
import type { ReactNode } from "react";

type Props = {
  common: Pick<StoryFilmSharedProps, "productScene"> & {
    width: number;
    height: number;
  };
  shot: ReturnType<typeof StoryFilmShared.getShotLayersAtFrame>["shot"];
  previous: ReturnType<typeof StoryFilmShared.getShotLayersAtFrame>["previous"];
  localFrame: number;
  layers: ReturnType<typeof StoryFilmShared.getShotLayersAtFrame>["layers"];
};

/**
 * Renders the optional outgoing transition shot layer behind the incoming shot
 * layer.
 */
export function _ShotLayers({
  common,
  shot,
  previous,
  localFrame,
  layers,
}: Readonly<Props>): ReactNode {
  return (
    <>
      {previous && layers.outgoing ? (
        <_OutgoingShotLayer
          {...common}
          shot={previous}
          layer={layers.outgoing}
        />
      ) : null}
      <_ShotLayer
        {...common}
        shot={shot}
        frame={localFrame}
        style={layers.incoming}
      />
    </>
  );
}
