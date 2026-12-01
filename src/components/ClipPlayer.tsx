import { convertFileSrc } from "@tauri-apps/api/core";
import { useCallback, useEffect, useRef, useState } from "react";
import { Clip } from "../api";
import Icon from "./Icon";
import { Spinner } from "./Ui";

/** "1:05" */
export function fmtClip(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

type Frames = { buf: ArrayBuffer; at: Uint32Array; len: Uint32Array; fps: number; w: number; h: number };

/**
 * The Clips module's videos (Motion JPEG .avi) play right here: every frame is a JPEG inside the file, drawn onto a
 * canvas at the clip's frame rate. Play / pause, scrub, speed, frame steps, fullscreen, save a frame.
 */
function parseAvi(buf: ArrayBuffer): Frames {
  const d = new DataView(buf);
  const tag = (o: number) => String.fromCharCode(d.getUint8(o), d.getUint8(o + 1), d.getUint8(o + 2), d.getUint8(o + 3));
  if (tag(0) !== "RIFF" || tag(8) !== "AVI ") throw new Error("Not a clip file");
  const us = d.getUint32(32, true) || 33333;
  const w = d.getUint32(64, true);
  const h = d.getUint32(68, true);
  // find the movi list, then walk its 00dc chunks
  const at: number[] = [];
  const len: number[] = [];
  let p = 12;
  while (p + 12 <= buf.byteLength) {
    const id = tag(p);
    const size = d.getUint32(p + 4, true);
    if (id === "LIST" && tag(p + 8) === "movi") {
      let q = p + 12;
      const end = Math.min(buf.byteLength, p + 8 + size);
      while (q + 8 <= end) {
        const cid = tag(q);
        const cs = d.getUint32(q + 4, true);
        if (cid === "00dc" && q + 8 + cs <= buf.byteLength) {
          at.push(q + 8);
          len.push(cs);
        }
        q += 8 + cs + (cs & 1);
      }
      break;
    }
    p += 8 + size + (size & 1);
  }
  if (!at.length) throw new Error("This clip has no pictures");
  return { buf, at: Uint32Array.from(at), len: Uint32Array.from(len), fps: Math.round(1_000_000 / us), w, h };
}

export default function ClipPlayer({ clip, onClose }: { clip: Clip; onClose: () => void }) {
  const [frames, setFrames] = useState<Frames | null>(null);
  const [error, setError] = useState("");
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState(1);
  const canvas = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const pos = useRef(0); // the frame shown, as a float for smooth timing
  const drawing = useRef(false);
  const want = useRef(-1);

  useEffect(() => {
    let dead = false;
    fetch(convertFileSrc(clip.path, "ccimg"))
      .then((r) => {
        if (!r.ok) throw new Error("Couldn't open the clip");
        return r.arrayBuffer();
      })
      .then((b) => !dead && setFrames(parseAvi(b)))
      .catch((e) => !dead && setError(String(e.message || e)));
    return () => {
      dead = true;
    };
  }, [clip.path]);

  // draws frame i (the newest request wins while a picture is still decoding)
  const draw = useCallback(
    (i: number) => {
      if (!frames || !canvas.current) return;
      want.current = i;
      if (drawing.current) return;
      drawing.current = true;
      const go = (n: number) => {
        const blob = new Blob([new Uint8Array(frames.buf, frames.at[n], frames.len[n])], { type: "image/jpeg" });
        createImageBitmap(blob)
          .then((bmp) => {
            const cv = canvas.current;
            if (cv) {
              if (cv.width !== bmp.width || cv.height !== bmp.height) {
                cv.width = bmp.width;
                cv.height = bmp.height;
              }
              cv.getContext("2d")?.drawImage(bmp, 0, 0);
            }
            bmp.close();
          })
          .catch(() => {})
          .finally(() => {
            if (want.current !== n) go(want.current);
            else drawing.current = false;
          });
      };
      go(i);
    },
    [frames],
  );

  // playback clock
  useEffect(() => {
    if (!frames) return;
    let raf = 0;
    let last = performance.now();
    const tick = (t: number) => {
      const dt = (t - last) / 1000;
      last = t;
      if (playing) {
        pos.current += dt * frames.fps * speed;
        if (pos.current >= frames.at.length) pos.current = 0; // loops
        const i = Math.floor(pos.current);
        setIndex(i);
        draw(i);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [frames, playing, speed, draw]);

  useEffect(() => {
    if (frames) draw(Math.floor(pos.current));
  }, [frames, draw]);

  const seek = useCallback(
    (i: number) => {
      if (!frames) return;
      const n = Math.max(0, Math.min(frames.at.length - 1, i));
      pos.current = n;
      setIndex(n);
      draw(n);
    },
    [frames, draw],
  );

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === " ") {
        e.preventDefault();
        setPlaying((p) => !p);
      } else if (e.key === "ArrowRight") seek(Math.floor(pos.current) + (e.shiftKey ? 1 : (frames?.fps ?? 30) * 5));
      else if (e.key === "ArrowLeft") seek(Math.floor(pos.current) - (e.shiftKey ? 1 : (frames?.fps ?? 30) * 5));
      else if (e.key === ".") {
        setPlaying(false);
        seek(Math.floor(pos.current) + 1);
      } else if (e.key === ",") {
        setPlaying(false);
        seek(Math.floor(pos.current) - 1);
      } else if (e.key.toLowerCase() === "f") box.current?.requestFullscreen?.();
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose, seek, frames]);

  function saveFrame() {
    canvas.current?.toBlob((b) => {
      if (!b) return;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(b);
      a.download = clip.name.replace(/\.avi$/i, "") + `_frame${index}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }, "image/png");
  }

  const total = frames ? frames.at.length : clip.frames;
  const fps = frames?.fps || clip.fps || 30;
  return (
    <div className="clip-player" onClick={onClose}>
      <div className="clip-box" ref={box} onClick={(e) => e.stopPropagation()}>
        <div className="clip-stage" onClick={() => setPlaying((p) => !p)}>
          {frames ? <canvas ref={canvas} /> : error ? <p className="muted">{error}</p> : <Spinner />}
        </div>
        <div className="clip-controls">
          <button className="icon-btn" title={playing ? "Pause (Space)" : "Play (Space)"} onClick={() => setPlaying((p) => !p)}>
            <Icon name={playing ? "pause" : "play"} size={16} fill />
          </button>
          <span className="clip-time">
            {fmtClip((index / fps) * 1000)} / {fmtClip((total / fps) * 1000)}
          </span>
          <input
            className="clip-seek"
            type="range"
            min={0}
            max={Math.max(0, total - 1)}
            value={index}
            onChange={(e) => seek(Number(e.target.value))}
          />
          <select className="clip-speed" value={speed} onChange={(e) => setSpeed(Number(e.target.value))} title="Speed">
            {[0.25, 0.5, 1, 1.5, 2].map((s) => (
              <option key={s} value={s}>
                {s}×
              </option>
            ))}
          </select>
          <button className="icon-btn" title="Save this frame as a picture" onClick={saveFrame} disabled={!frames}>
            <Icon name="image" size={15} />
          </button>
          <button className="icon-btn" title="Fullscreen (F)" onClick={() => box.current?.requestFullscreen?.()}>
            <Icon name="fullscreen" size={15} />
          </button>
          <button className="icon-btn" title="Close (Esc)" onClick={onClose}>
            <Icon name="x" size={15} />
          </button>
        </div>
        <p className="clip-hint muted">Space play/pause · ← → 5 s · , . one frame · F fullscreen</p>
      </div>
    </div>
  );
}
