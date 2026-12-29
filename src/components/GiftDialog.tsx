import { useEffect, useState } from "react";
import { api, GiftFriend, msg, ShopKind, Wallet } from "../api";
import { toast } from "../stores";
import Coin from "./Coin";
import Face from "./Face";
import Icon from "./Icon";
import { Modal, Spinner } from "./Ui";

// Send a cosmetic to a friend: you pay the points, they own it and get told it's from you.
export default function GiftDialog({ kind, id, name, onClose, onSent }: { kind: ShopKind; id: string; name: string; onClose: () => void; onSent: (w: Wallet) => void }) {
  const [data, setData] = useState<{ friends: GiftFriend[]; price: number; points: number } | null>(null);
  const [error, setError] = useState("");
  const [to, setTo] = useState<GiftFriend | null>(null);
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  useEffect(() => {
    api.giftable(kind, id).then(setData).catch((e) => setError(msg(e)));
  }, [kind, id]);
  const short = data ? Math.max(0, data.price - data.points) : 0;

  async function send() {
    if (!to) return;
    setSending(true);
    try {
      const r = await api.gift(to.uuid, kind, id, note.trim());
      toast(`${to.name} got ${name}!`, "ok");
      onSent(r.wallet);
      setSent(true); // the present gets its lid and flies off, then the window closes
      setTimeout(onClose, 2100);
    } catch (e) {
      toast(msg(e), "error");
    } finally {
      setSending(false);
    }
  }

  if (sent && to)
    return (
      <Modal title="Send a gift" onClose={onClose} width={440}>
        <div className="gift-fly" aria-hidden="true">
          <svg viewBox="0 0 120 120" width="150" height="150">
            <g className="gift-box">
              <path d="M22 58 60 44l38 14-38 14z" fill="#32216f" />
              <path d="M22 58 60 72v38L22 94z" fill="#7b5cf0" />
              <path d="M98 58 60 72v38l38-16z" fill="#5a3fc4" />
              <path d="M36 63l10 4v38l-10-4zM84 63l-10 4v38l10-4z" fill="#ffd36b" />
              <g className="gift-lid">
                <path d="M60 36 18 51l42 16 42-16z" fill="#a78fff" />
                <path d="M18 51l42 16v10L18 61z" fill="#8568f5" />
                <path d="M102 51 60 67v10l42-16z" fill="#6749d6" />
                <path d="M34 57l11 4 42-16-11-4zM86 57l-11 4-42-16 11-4z" fill="#ffd36b" />
                <path d="M60 50c-4-16-24-20-24-10 0 8 14 10 24 10zM60 50c4-16 24-20 24-10 0 8-14 10-24 10z" fill="#ffe08f" stroke="#e0a93a" strokeWidth="2" />
              </g>
            </g>
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <circle key={i} className="gift-dust" style={{ animationDelay: `${0.95 + i * 0.09}s` }} cx={48 + ((i * 11) % 27)} cy={92 - i * 9} r={2 + (i % 3)} fill={i % 2 ? "#ffd36b" : "#fff"} />
            ))}
          </svg>
          <b>{`${to.name} got ${name}!`}</b>
        </div>
      </Modal>
    );

  return (
    <Modal title="Send a gift" onClose={onClose} width={440}>
      <div className="gift">
        <div className="gift-item">
          <Icon name="gift" size={18} />
          <div>
            <b>{name}</b>
            <span className="muted small">{data ? `You have ${data.points.toLocaleString()} points` : "Loading…"}</span>
          </div>
          {data && (
            <span className="gift-price">
              <Coin size={15} /> {data.price.toLocaleString()}
            </span>
          )}
        </div>
        <h4>Who is it for?</h4>
        {error ? (
          <p className="error small">{error}</p>
        ) : !data ? (
          <div className="center pad">
            <Spinner />
          </div>
        ) : data.friends.length === 0 ? (
          <p className="muted small">Add friends first: gifts can only go to friends.</p>
        ) : (
          <div className="gift-list">
            {data.friends.map((f) => (
              <button key={f.uuid} className={"gift-friend" + (to?.uuid === f.uuid ? " on" : "")} disabled={f.has} onClick={() => setTo(f)}>
                <Face name={f.name} size={26} />
                <span>{f.name}</span>
                {f.has && <small className="muted">Already has it</small>}
              </button>
            ))}
          </div>
        )}
        <input placeholder="Add a message (optional)" value={note} maxLength={120} onChange={(e) => setNote(e.target.value)} />
        <button className="btn primary wide" disabled={!to || sending || !data || short > 0} onClick={send}>
          {sending ? <Spinner size={13} /> : <Icon name="gift" size={15} />}{" "}
          {!to ? "Pick a friend" : short > 0 ? `${short.toLocaleString()} more points needed` : `Send to ${to.name} · ${data?.price.toLocaleString()} points`}
        </button>
      </div>
    </Modal>
  );
}
