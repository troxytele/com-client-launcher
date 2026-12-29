import { useEffect, useRef, useState } from "react";
import { EMOTES, EmoteInfo } from "../emotes";
import { emotePicture, emotePlay } from "../emoteShots";
import { Shop } from "../api";
import Coin from "./Coin";

/** Your own player doing the emote: a still picture that starts moving when you point at it. */
function EmoteArt({ e, skin, slim, play }: { e: EmoteInfo; skin: string; slim: boolean; play: boolean }) {
  const [pic, setPic] = useState<string | null>(null);
  const [moving, setMoving] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let here = true;
    let near = false;
    // only what's on screen (or just below) gets drawn
    const io = new IntersectionObserver(
      ([x]) => {
        near = x.isIntersecting;
        if (!near) return;
        emotePicture(e.id, skin, slim, () => here && near)
          .then((u) => here && u && (setPic(u), io.disconnect()))
          .catch(() => undefined);
      },
      { rootMargin: "300px" },
    );
    if (box.current) io.observe(box.current);
    return () => {
      here = false;
      io.disconnect();
    };
  }, [e.id, skin, slim]);
  useEffect(() => {
    if (!play || !canvas.current) return;
    const stop = emotePlay(canvas.current, e.id, skin, slim, () => setMoving(true));
    return () => {
      stop();
      setMoving(false);
    };
  }, [play, e.id, skin, slim]);
  return (
    <div ref={box} className="emote-live">
      {pic && <img src={pic} alt="" style={{ visibility: moving ? "hidden" : "visible" }} />}
      <canvas ref={canvas} style={{ visibility: moving ? "visible" : "hidden" }} />
    </div>
  );
}

// The Locker's emotes: click one and your 3D player does it (the same poses as the game's emote wheel).
// Most are free; the ones with a price are bought here like any cosmetic. In game you play them from the wheel.
export default function EmotesPanel({ shop, playing, onPlay, onBuy, buying, skin, slim, query }: {
  query: string;
  skin: string; slim: boolean; shop: Shop | null; playing: string | null; onPlay: (id: string | null) => void; onBuy: (id: string) => void; buying: string;
}) {
  const [over, setOver] = useState<string | null>(null);
  const item = (id: string) => shop?.items.find((i) => (i.kind as string) === "emote" && i.id === id);
  const has = (id: string) => !item(id) || !!item(id)?.owned || !!shop?.wallet.everything;
  const q = query.trim().toLowerCase();
  const list = EMOTES.filter((e) => (!shop || item(e.id)) && (!q || `${e.name} ${e.desc}`.toLowerCase().includes(q)));
  const sorted = [...list.filter((e) => has(e.id)), ...list.filter((e) => !has(e.id))]; // yours first
  return (
    <>
      <p className="muted small emotes-tip">Point at one to watch it, click it to see it big. In game, hold the emote key and point at one: every Com Client player sees it.</p>
      <div className="shop-grid">
        {sorted.map((e) => {
          const it = item(e.id);
          const owned = has(e.id);
          return (
            <button key={e.id} className={"shop-card" + (playing === e.id ? " on" : "") + (owned ? "" : " locked")} title={e.desc}
              onPointerEnter={() => setOver(e.id)} onPointerLeave={() => setOver((o) => (o === e.id ? null : o))}
              onClick={() => onPlay(playing === e.id ? null : e.id)}>
              {e.new && <span className="new-badge">New</span>}
              <div className="shop-art emote-art">
                <EmoteArt e={e} skin={skin} slim={slim} play={over === e.id} />
              </div>
              <b>{e.name}</b>
              <small className="muted">{e.desc}</small>
              {!it ? (
                <span className="price">Free</span>
              ) : owned ? (
                <span className="price">Owned</span>
              ) : (
                <span
                  role="button"
                  className="price cost buy-emote"
                  onClick={(ev) => {
                    ev.stopPropagation();
                    if (!buying) onBuy(e.id);
                  }}
                >
                  {buying === "emote:" + e.id ? "Buying…" : <><Coin size={13} /> {it.price.toLocaleString()} · Unlock</>}
                </span>
              )}
            </button>
          );
        })}
      </div>
      {!sorted.length && <p className="muted small">Nothing found.</p>}
    </>
  );
}
