import { EMOTES } from "../emotes";
import { Shop } from "../api";
import Coin from "./Coin";

// The Locker's emotes: click one and your 3D player does it (the same poses as the game's emote wheel).
// Most are free; the ones with a price are bought here like any cosmetic. In game you play them from the wheel.
export default function EmotesPanel({ shop, playing, onPlay, onBuy, buying }: {
  shop: Shop | null; playing: string | null; onPlay: (id: string | null) => void; onBuy: (id: string) => void; buying: string;
}) {
  const item = (id: string) => shop?.items.find((i) => (i.kind as string) === "emote" && i.id === id);
  return (
    <>
      <p className="muted small emotes-tip">Click one to see it. In game, hold the emote key and point at one: every Com Client player sees it.</p>
      <div className="shop-grid">
        {EMOTES.map((e) => {
          const it = item(e.id);
          const owned = !it || it.owned || !!shop?.wallet.everything;
          return (
            <button key={e.id} className={"shop-card" + (playing === e.id ? " on" : "") + (owned ? "" : " locked")} title={e.desc}
              onClick={() => onPlay(playing === e.id ? null : e.id)}>
              {e.new && <span className="new-badge">New</span>}
              <div className="shop-art emote-art">
                {e.icon ? <img src={`/emotes/${e.id}.png`} alt="" /> : <span className="emote-emoji">{e.emoji}</span>}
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
    </>
  );
}
