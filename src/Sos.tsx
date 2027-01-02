import { useState, useEffect, useRef, useCallback } from "react";
import { request } from "./auth/api";
import "./sos.css";
type AlertRow = {
  id: number;
  flagged?: boolean;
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
function pulse(ctx: AudioContext) {
  const tone = ctx.createOscillator(),
    vol = ctx.createGain(),
    now = ctx.currentTime;
  tone.connect(vol).connect(ctx.destination);
  vol.gain.setValueAtTime(0, now);
  for (let i = 0; i < 4; i++) {
    const t = now + i * 0.5;
    tone.frequency.setValueAtTime(720, t);
    tone.frequency.linearRampToValueAtTime(1090, t + 0.38);
    vol.gain.setValueAtTime(0, t);
    vol.gain.linearRampToValueAtTime(0.23, t + 0.015);
    vol.gain.setValueAtTime(0.23, t + 0.34);
    vol.gain.linearRampToValueAtTime(0, t + 0.38);
  }
  tone.start(now);
  tone.stop(now + 2);
  return () => {
    tone.disconnect();
    vol.disconnect();
  };
}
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
    }, 3000);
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
  const ctx = useRef<AudioContext | null>(null);
  const [armed, arm] = useState(false),
    [blocked, block] = useState(false);
  const test = async () => {
    try {
      const a = (ctx.current ??= new AudioContext());
      a.onstatechange = () => {
        if (ctx.current === a) arm(a.state === "running");
      };
      await a.resume();
      if (ctx.current !== a) return;
      if (a.state !== "running") throw Error();
      arm(true);
      block(false);
      if (!active.some((x) => x.state === "Open")) pulse(a);
    } catch {
      block(true);
      arm(false);
    }
  };
  useEffect(
    () => () => {
      const a = ctx.current;
      ctx.current = null;
      if (a) {
        a.onstatechange = null;
        void a.close();
      }
    },
    [],
  );
  const live = active.some((x) => x.state === "Open" && x.category !== "drill");
  const drill = active.find(
    (x) => x.state === "Open" && x.category === "drill",
  )?.id;
  const played = useRef<number>(0);
  useEffect(() => {
    const a = ctx.current;
    if (!a || !armed) return;
    let cancel: (() => void) | undefined;
    const ring = () => {
      cancel?.();
      if (document.hidden || a.state !== "running") return;
      if (live) cancel = pulse(a);
      else if (drill && played.current !== drill) {
        played.current = drill;
        cancel = pulse(a);
      }
    };
    ring();
    const timer = window.setInterval(ring, 4000);
    document.addEventListener("visibilitychange", ring);
    return () => {
      cancel?.();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", ring);
    };
  }, [armed, live, drill]);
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
      {armed ? (
        <p role="status">SOS sound enabled while this tab is visible</p>
      ) : (
        <button onClick={() => void test()}>Enable &amp; test SOS sound</button>
      )}
      {blocked && (
        <p role="alert">Audio unavailable. Check browser sound settings.</p>
      )}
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
                {x.flagged && (
                  <p role="alert">
                    Resident reported an accidental tap. Verify directly before
                    resolving.
                  </p>
                )}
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
