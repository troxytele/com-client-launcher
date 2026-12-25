import { useEffect, useState } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { api, msg } from "../api";
import { copyText } from "../shotLinks";
import { toast } from "../stores";

/** Settings row: a code for /link in the Com Client Discord. Always there: without an answer it says why and offers another try. */
export default function DiscordLink() {
  const [link, setLink] = useState<{ linked: boolean; discord: string | null } | null>(null);
  const [code, setCode] = useState<{ code: string; until: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const load = () => api.serverGet<{ linked: boolean; discord: string | null }>("/discord/link").then(
      (l) => {
        setProblem("");
        setLink(l);
      },
      (e) => setProblem(msg(e)),
    );
  useEffect(() => void load(), []);

  // while a code is shown: notice when it was used in Discord, and drop it when it has run out
  useEffect(() => {
    if (!code) return;
    const t = setInterval(() => (Date.now() > code.until ? setCode(null) : load()), 8000);
    return () => clearInterval(t);
  }, [code]);
  useEffect(() => {
    if (link?.linked) setCode(null);
  }, [link]);

  async function run(job: () => Promise<void>) {
    setBusy(true);
    try {
      await job();
    } catch (e) {
      toast(msg(e), "error");
    }
    setBusy(false);
  }
  const make = () =>
    run(async () => {
      const r = await api.serverPost<{ code: string; expires_in: number }>("/discord/code");
      setCode({ code: r.code, until: Date.now() + r.expires_in * 1000 });
      if (await copyText("/link " + r.code)) toast("Copied", "ok");
    });
  const unlink = () =>
    run(async () => {
      await api.serverPost("/discord/unlink");
      await load();
    });

  return (
    <div className="setting">
      <div>
        <b>Discord account</b>
        {!link ? (
          <span>{problem || "Loading..."}</span>
        ) : link.linked ? (
          <span>
            <span>Linked with</span> <b className="notranslate">{link.discord || "Discord"}</b>
          </span>
        ) : code ? (
          <span>{'Press "Enter code" in the Com Client Discord and paste this. The code works once, for 10 minutes.'}</span>
        ) : (
          <span>Link it to get your roles and rewards in the Com Client Discord</span>
        )}
      </div>
      {!link ? (
        <div style={{ display: "flex", gap: 8 }}>
          <button className="btn small" onClick={() => openUrl("https://comclient.xyz/discord")}>
            Join Discord
          </button>
          {problem && (
            <button className="btn small" disabled={busy} onClick={() => run(load)}>
              Try again
            </button>
          )}
        </div>
      ) : link.linked ? (
        <button className="btn small" disabled={busy} onClick={unlink}>
          Unlink
        </button>
      ) : code ? (
        <button className="btn small" onClick={() => copyText("/link " + code.code).then((ok) => ok && toast("Copied", "ok"))} title="Copy">
          <code>/link {code.code}</code>
        </button>
      ) : (
        <div style={{ display: "flex", gap: 8 }}>
          <button className="btn small" onClick={() => openUrl("https://comclient.xyz/discord")}>
            Join Discord
          </button>
          <button className="btn small" disabled={busy} onClick={make}>
            Get a code
          </button>
        </div>
      )}
    </div>
  );
}
