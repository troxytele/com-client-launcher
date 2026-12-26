import { useEffect, useState } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { api, msg } from "../api";
import { copyText } from "../shotLinks";
import { toast } from "../stores";

const LOCKER = "https://comclient.xyz/cosmetics";

/** Settings row: opens the website signed in as you (with a code that works once), and signs it out again everywhere. */
export default function WebsiteLogin() {
  const [on, setOn] = useState<string[]>([]);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const load = () =>
    api.serverGet<{ sessions: { device: string }[] }>("/web/sessions").then(
      (r) => setOn(r.sessions.map((s) => s.device)),
      () => {},
    );
  useEffect(() => void load(), []);
  useEffect(() => {
    if (!code) return;
    const look = setInterval(load, 5000); // notices when the website is signed in
    const old = setTimeout(() => setCode(""), 300_000);
    return () => (clearInterval(look), clearTimeout(old));
  }, [code]);

  async function run(job: () => Promise<void>) {
    setBusy(true);
    try {
      await job();
    } catch (e) {
      toast(msg(e), "error");
    }
    setBusy(false);
  }
  const signIn = () =>
    run(async () => {
      const r = await api.serverPost<{ code: string }>("/web/code");
      setCode(r.code);
      await openUrl(`${LOCKER}#login=${r.code}`);
    });
  const signOut = () =>
    run(async () => {
      await api.serverPost("/web/signout_all");
      setCode("");
      await load();
      toast("Signed out everywhere", "ok");
    });

  return (
    <div className="setting">
      <div>
        <b>Website</b>
        {code ? (
          <span>Your browser opens signed in. On another device, type this code on comclient.xyz. Never give it to anybody: it opens your account.</span>
        ) : on.length ? (
          <span>
            <span>Signed in with</span> <b className="notranslate">{on.join(", ")}</b>
          </span>
        ) : (
          <span>See your points, buy cosmetics and change your outfit and status in the browser</span>
        )}
      </div>
      <div style={{ display: "flex", gap: 8 }}>
        {on.length > 0 && (
          <button className="btn small" disabled={busy} onClick={signOut}>
            Sign out everywhere
          </button>
        )}
        {code && (
          <button className="btn small" title="Copy" onClick={() => copyText(code).then((ok) => ok && toast("Copied", "ok"))}>
            <code>{code}</code>
          </button>
        )}
        <button className="btn small" disabled={busy} onClick={signIn}>
          Sign in
        </button>
      </div>
    </div>
  );
}
