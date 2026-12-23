import { useEffect, useMemo, useRef, useState } from "react";
import { startScene } from "../scenes";
import { getLook, onLook } from "../theme";

// One of the game's rendered menu backgrounds; its small picture stands in until it is ready (or if WebGL is missing).
function Scene({ file, moving }: { file: string; moving: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    let stop: (() => void) | null = null;
    let gone = false;
    startScene(ref.current!, file, moving, () => !gone && setOn(true))
      .then((s) => (gone ? s() : (stop = s)))
      .catch((e) => console.warn("menu background", e));
    return () => {
      gone = true;
      stop?.();
    };
  }, [file, moving]);
  return (
    <div className="scene">
      <img src={`/scenes/${file}.webp`} alt="" />
      <canvas ref={ref} className={on ? "on" : ""} />
    </div>
  );
}

// The window background: black, a fine dot grid that fades out to the edges, a slow light in the theme color and
// (unless turned off in Settings) specks of dust drifting up.
export default function Backdrop() {
  const [moving, setMoving] = useState(getLook().stars);
  const [scene, setScene] = useState(getLook().scene);
  const [festive, setFestive] = useState(getLook().festive);
  useEffect(
    () =>
      onLook((l) => {
        setMoving(l.stars);
        setScene(l.scene);
        setFestive(l.festive);
      }),
    [],
  );
  // Christmas look: soft snowflakes falling and swaying
  const snow = useMemo(() => {
    let seed = 7;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    return Array.from({ length: 46 }, () => ({
      x: rnd() * 100,
      s: 2 + Math.round(rnd() * 3),
      o: 0.25 + rnd() * 0.5,
      d: 12 + rnd() * 14,
      delay: -rnd() * 26,
      sway: 10 + rnd() * 30,
      blur: rnd() < 0.3 ? 1 : 0,
    }));
  }, []);

  const dust = useMemo(() => {
    let seed = 11;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    return Array.from({ length: 34 }, () => ({
      x: rnd() * 100,
      s: rnd() < 0.3 ? 2 : 1,
      o: 0.2 + rnd() * 0.5,
      d: 14 + rnd() * 18,
      delay: -rnd() * 30,
      drift: (rnd() - 0.5) * 60,
    }));
  }, []);

  return (
    <div className="backdrop">
      {scene ? (
        <Scene key={scene + moving} file={scene} moving={moving} />
      ) : (
        <>
          <div className="dots" />
          <div className="sweep" />
        </>
      )}
      {festive && moving && scene !== "village" && (
        <div className="snow">
          {snow.map((p, i) => (
            <i
              key={i}
              style={
                {
                  left: p.x + "%",
                  width: p.s,
                  height: p.s,
                  opacity: p.o,
                  filter: p.blur ? "blur(1px)" : undefined,
                  animationDuration: p.d + "s, " + (3 + (i % 4)) + "s",
                  animationDelay: p.delay + "s, " + p.delay / 3 + "s",
                  "--sway": p.sway + "px",
                } as React.CSSProperties
              }
            />
          ))}
        </div>
      )}
      {festive && <div className="frost" />}
      {moving && !festive && !scene && (
        <div className="dust">
          {dust.map((p, i) => (
            <i
              key={i}
              style={
                {
                  left: p.x + "%",
                  width: p.s,
                  height: p.s,
                  opacity: p.o,
                  animationDuration: p.d + "s",
                  animationDelay: p.delay + "s",
                  "--drift": p.drift + "px",
                } as React.CSSProperties
              }
            />
          ))}
        </div>
      )}
    </div>
  );
}
