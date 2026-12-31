import { useEffect, useRef, useState } from 'react';
import { type Layer, layersOf, type PlaybackEngine, type PlaybackState } from './playback-engine';

/** Shows the engine's layers full screen and tells it how playback goes. */
export function Stage({ engine, state }: { engine: PlaybackEngine; state: PlaybackState }) {
  return (
    <div className="stage">
      {layersOf(state).map((layer) => {
        const hidden = layer === state.next;
        return layer.item.kind === 'video' ? (
          <VideoLayer key={layer.id} layer={layer} engine={engine} />
        ) : (
          <div key={layer.id} className={hidden ? 'layer layer-hidden' : 'layer layer-filled'}>
            <img src={layer.url} alt="" onError={() => engine.failedToPlay(layer.id)} />
          </div>
        );
      })}
    </div>
  );
}

function VideoLayer({ layer, engine }: { layer: Layer; engine: PlaybackEngine }) {
  const video = useRef<HTMLVideoElement>(null);
  const [started, setStarted] = useState(false);

  useEffect(() => {
    const element = video.current;
    if (!element) return;
    element.src = layer.url;
    return () => {
      // Frees the decoder now rather than at the next garbage collection.
      element.removeAttribute('src');
      element.load();
    };
  }, [layer.url]);

  return (
    // Transparent until the first frame, so the previous image stays visible.
    <div className={started ? 'layer layer-filled' : 'layer'}>
      <video
        ref={video}
        autoPlay
        // Browsers refuse to start videos with sound without a click.
        muted
        playsInline
        onPlaying={() => setStarted(true)}
        onTimeUpdate={() => engine.progressed(layer.id)}
        onEnded={() => engine.ended(layer.id)}
        onError={() => engine.failedToPlay(layer.id)}
      />
    </div>
  );
}
