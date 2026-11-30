import { useEffect, useState } from "react";
import { api, CarryPlan, msg, Profile } from "../api";
import { toast } from "../stores";
import Icon from "./Icon";
import ProfileIcon from "./ProfileIcon";
import { Modal, Spinner } from "./Ui";

// After a new profile is made: bring mods (in the version for the new Minecraft), resource packs, shader packs and
// settings over from an older profile. Mods with no version for the new Minecraft are shown, but can't be picked.

export default function CarryDialog({ target, profiles, onClose }: { target: Profile; profiles: Profile[]; onClose: () => void }) {
  const mc = target.version || "1.21.11";
  // most recently played profile first
  const sorted = [...profiles].sort((a, b) => (b.last_played || 0) - (a.last_played || 0));
  const [from, setFrom] = useState(sorted[0]?.id ?? "");
  const [plan, setPlan] = useState<CarryPlan | null>(null);
  const [error, setError] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [packs, setPacks] = useState(true);
  const [shaders, setShaders] = useState(true);
  const [settings, setSettings] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!from) return;
    setPlan(null);
    setError("");
    api
      .carryPlan(from, target.id)
      .then((p) => {
        setPlan(p);
        setPicked(new Set(p.mods.filter((m) => m.status === "ok" && m.enabled).map((m) => m.project)));
      })
      .catch((e) => setError(msg(e)));
  }, [from]);

  const ok = plan?.mods.filter((m) => m.status === "ok") ?? [];
  const missing = (plan?.mods.length ?? 0) - ok.length;

  function toggle(project: string, on: boolean) {
    const n = new Set(picked);
    if (on) n.add(project);
    else n.delete(project);
    setPicked(n);
  }

  async function run() {
    setBusy(true);
    try {
      const res = await api.carryApply(from, target.id, [...picked], packs && !!plan?.packs, shaders && !!plan?.shaders, settings && !!plan?.settings);
      toast(res, "ok");
      onClose();
    } catch (e) {
      setError(msg(e));
      setBusy(false);
    }
  }

  const src = profiles.find((p) => p.id === from);

  return (
    <Modal title={`Bring things into Minecraft ${mc}?`} onClose={() => !busy && onClose()} width={600}>
      <p className="muted small">Copy from an older profile. Mods are downloaded again in their version for {mc}.</p>
      <div className="carry-from">
        {src && <ProfileIcon icon={src.icon} size={30} />}
        <select value={from} disabled={busy} onChange={(e) => setFrom(e.target.value)}>
          {sorted.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} · {p.version || "1.21.11"}
            </option>
          ))}
        </select>
      </div>

      {!plan && !error && (
        <div className="carry-loading">
          <Spinner size={16} /> <span className="muted small">Checking its mods on Modrinth…</span>
        </div>
      )}

      {plan && (
        <>
          <div className="imp-parts">
            <label className={"imp-part" + (plan.packs ? "" : " off")}>
              <input type="checkbox" checked={packs && !!plan.packs} disabled={!plan.packs || busy} onChange={(e) => setPacks(e.target.checked)} />
              <span>Resource packs</span>
              <small>{plan.packs}</small>
            </label>
            <label className={"imp-part" + (plan.shaders ? "" : " off")}>
              <input type="checkbox" checked={shaders && !!plan.shaders} disabled={!plan.shaders || busy} onChange={(e) => setShaders(e.target.checked)} />
              <span>Shader packs</span>
              <small>{plan.shaders}</small>
            </label>
            <label className={"imp-part" + (plan.settings ? "" : " off")}>
              <input type="checkbox" checked={settings && plan.settings} disabled={!plan.settings || busy} onChange={(e) => setSettings(e.target.checked)} />
              <span>Settings & keybinds</span>
              <small>{plan.settings ? "" : "none"}</small>
            </label>
          </div>

          <div className="carry-head">
            <b>
              Mods <span className="muted small">· {picked.size} of {ok.length} picked{missing > 0 ? ` · ${missing} not available for ${mc}` : ""}</span>
            </b>
            <div className="row-gap">
              <button className="btn small" disabled={busy || !ok.length} onClick={() => setPicked(new Set(ok.map((m) => m.project)))}>
                Select all
              </button>
              <button className="btn small" disabled={busy || !picked.size} onClick={() => setPicked(new Set())}>
                None
              </button>
            </div>
          </div>
          <div className="carry-list">
            {plan.mods.length === 0 && <p className="muted small">This profile has no mods.</p>}
            {plan.mods.map((m) => {
              const can = m.status === "ok";
              return (
                <label key={m.file} className={"carry-mod" + (can ? "" : " off")}>
                  <input type="checkbox" checked={can && picked.has(m.project)} disabled={!can || busy} onChange={(e) => toggle(m.project, e.target.checked)} />
                  {m.icon ? <img src={m.icon} alt="" /> : <span className="carry-icon"><Icon name="box" size={14} /></span>}
                  <span className="carry-name">{m.name || m.file}</span>
                  <small className={"carry-st " + m.status}>
                    {m.status === "ok" ? m.version : m.status === "none" ? `No version for ${mc}` : "Not on Modrinth"}
                  </small>
                </label>
              );
            })}
          </div>
        </>
      )}

      {error && <p className="imp-error">{error}</p>}
      <div className="modal-actions">
        <button className="btn" disabled={busy} onClick={onClose}>
          Skip
        </button>
        <button className="btn primary" disabled={busy || !plan} onClick={run}>
          {busy ? <Spinner size={13} /> : <Icon name="download" size={14} />} Bring over
        </button>
      </div>
    </Modal>
  );
}
