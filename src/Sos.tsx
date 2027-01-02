import { useState, useEffect, useRef, useCallback } from "react";
import { request } from "./auth/api";
import "./sos.css";
type AlertRow = {
  id: number;
  state: string;
  location: string;
  category: string;
  opened: string;
  ack: string | null;
  ackAt: string | null;
  actor: number | null;
  gate: number | null;
  closed: string | null;
  note: string | null;
  closedBy: number | null;
};
type Board = { site: number; zone: string; items: AlertRow[] };
const kinds: Record<string, string> = {
  drill: "TEST • Drill",
  medical: "Medical",
  fire: "Fire",
  security: "Security",
  help: "Other help",
};
export default function Sos({ history }: { history: boolean }) {
  const [data, set] = useState<Board>(),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [notes, edit] = useState<Record<number, string>>({});
  const lock = useRef(false);
  const load = useCallback(async (body?: Record<string, string>) => {
    if (lock.current) return;
    lock.current = true;
    wait(true);
    try {
      const res = await request("/api/client/desk/sos", body);
      set(res.data as Board);
      fail("");
    } catch {
      fail(
        "Could not confirm the latest status. Refresh before acting. Contact security directly if urgent.",
      );
    } finally {
      lock.current = false;
      wait(false);
    }
  }, []);
  useEffect(() => {
    void load();
    const timer = setInterval(() => {
      if (!document.hidden) void load();
    }, 8000);
    const resume = () => {
      if (!document.hidden) void load();
    };
    document.addEventListener("visibilitychange", resume);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [load]);
  const active = data?.items.filter((x) => x.state !== "Resolved") ?? [];
  if (!history && !active.length && !error) return null;
  return (
    <section className="sosBoard" aria-label="Resident alerts">
      <header>
        <strong aria-live="polite">
          Resident SOS · {data ? active.length + " active" : "Checking…"}
        </strong>
        <button disabled={busy} onClick={() => void load()}>
          Refresh
        </button>
      </header>
      {error && <p role="alert">{error}</p>}
      {history && (
        <p>
          Active requests and the last 20 resolutions · {data?.zone} · Updates
          while this tab is visible
        </p>
      )}
      {data &&
        (history ? data.items : active).map((x) => {
          const done = x.state === "Resolved";
          const note = notes[x.id] ?? "";
          const act = (op: string) =>
            void load({
              op,
              id: String(x.id),
              site: String(data.site),
              note: note.trim(),
            });
          return (
            <article
              key={x.id}
              className={
                done ? "closed" : x.category === "drill" ? "drill" : "urgent"
              }
            >
              <div>
                <b>
                  {kinds[x.category]} · #{x.id} · {x.location}
                </b>
                <p>
                  {x.opened} · {x.state}
                </p>
                {x.ack && (
                  <p>
                    Acknowledged by {x.ack} #{x.actor}
                    {x.gate ? " · Gate #" + x.gate : ""} · {x.ackAt}
                  </p>
                )}
                {done && (
                  <p>
                    Admin #{x.closedBy} · {x.closed} · {x.note}
                  </p>
                )}
              </div>
              {x.state === "Open" && (
                <button disabled={busy || !!error} onClick={() => act("ack")}>
                  Acknowledge
                </button>
              )}
              {x.state === "Acknowledged" && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (
                      note.trim() &&
                      window.confirm(
                        "Resolve alert #" + x.id + " at " + x.location + "?",
                      )
                    )
                      act("close");
                  }}
                >
                  <input
                    aria-label={"Resolution for alert " + x.id}
                    required
                    maxLength={240}
                    placeholder="Resolution shared with resident"
                    value={note}
                    onChange={(e) => edit({ ...notes, [x.id]: e.target.value })}
                  />
                  <button disabled={!note.trim() || busy || !!error}>
                    Resolve
                  </button>
                </form>
              )}
            </article>
          );
        })}
    </section>
  );
}
