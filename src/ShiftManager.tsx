import { useEffect, useState, useRef, type FormEvent } from "react";
import {
  Clock,
  ChevronLeft,
  ChevronRight,
  Plus,
  CalendarDays,
  Pencil,
  X,
  UserRound,
  RefreshCw,
} from "lucide-react";
import { request } from "./auth/api";
import "./shifts.css";
type Template = {
  key: string;
  revision: number;
  name: string;
  start: string;
  finish: string;
  active: boolean;
};
type Guard = { id: string; name: string; active: boolean };
type Row = {
  id: number;
  guard_id: number;
  revision: number;
  day: string;
  name: string;
  start: string;
  finish: string;
  kind: string;
  active: number;
};
type Data = { templates: Template[]; guards: Guard[]; rows: Row[] };
const path = "/api/client/desk/shifts";
const days = [
  "No weekly off",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];
const local = (d: Date) =>
  new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
const add = (s: string, n: number) =>
  new Date(Date.parse(s + "T00:00:00Z") + 86400000 * n)
    .toISOString()
    .slice(0, 10);
const monday = (s: string) =>
  add(s, -((new Date(s + "T00:00:00Z").getUTCDay() + 6) % 7));
const fmt = (s: string) =>
  new Date(s + "T00:00:00Z").toLocaleDateString("en-GB", {
    timeZone: "UTC",
    weekday: "short",
    month: "short",
    day: "numeric",
  });
const hours = (t: { start: string; finish: string }) =>
  t.start + " – " + t.finish + (t.finish < t.start ? " (+1 day)" : "");
export default function ShiftManager({
  guard,
  refresh,
}: {
  guard: string;
  refresh: () => Promise<void>;
}) {
  const today = local(new Date());
  const [week, W] = useState(monday(today)),
    [filter, F] = useState(guard),
    [history, H] = useState(false);
  const [data, D] = useState<Data>({ templates: [], guards: [], rows: [] }),
    [error, E] = useState(""),
    [notice, N] = useState(""),
    [busy, B] = useState(false),
    [loading, L] = useState(true),
    [seq, S] = useState(0);
  const [mode, M] = useState(""),
    [tpl, T] = useState<Template>(),
    [row, R] = useState<Row>(),
    [num, C] = useState(1),
    [start, A] = useState(today),
    [end, Z] = useState(add(today, 6));
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    let live = true;
    L(true);
    E("");
    request(path + "?from=" + week)
      .then((r) => {
        if (
          !Array.isArray(r?.data?.templates) ||
          !Array.isArray(r.data.rows) ||
          !Array.isArray(r.data.guards)
        )
          throw Error("Check Shift Management API.");
        if (live) D(r.data);
      })
      .catch((e) => {
        if (live) {
          D({ templates: [], guards: [], rows: [] });
          E(e.message);
        }
      })
      .finally(() => {
        if (live) L(false);
      });
    return () => {
      live = false;
    };
  }, [week, seq]);
  const active = data.guards.filter((g) => g.active),
    available = data.templates.filter((t) => t.active);
  const name = (id: number) => data.guards.find((g) => g.id === String(id));
  const rows = data.rows.filter(
    (r) =>
      (!filter || filter === String(r.guard_id)) && (history || !!r.active),
  );
  function open(m: string, t?: Template, r?: Row) {
    const date = week === monday(today) ? today : week;
    A(date);
    Z(add(date, 6));
    C(1);
    T(t);
    R(r);
    M(m);
    N("");
    E("");
    dialog.current?.showModal();
  }
  function close() {
    dialog.current?.close();
    M("");
    E("");
  }
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const f = new FormData(e.currentTarget),
      body: Record<string, string> = { op: mode };
    f.forEach((v, k) => (body[k] = String(v).trim()));
    if (mode === "assign") body.rotation = f.getAll("rotation").join(",");
    B(true);
    E("");
    try {
      const r = await request(path, body);
      if (!r?.success)
        throw Error("Save not confirmed. Refresh before retrying.");
      if (mode === "assign") {
        W(monday(body.from));
        F(body.guard);
        H(false);
      }
      if (mode === "replace") F("");
      close();
      N(
        mode === "assign"
          ? "Roster saved for " + body.from + " to " + body.until + "."
          : mode === "replace"
            ? "Replacement saved."
            : mode === "cancel"
              ? "Assignment cancelled."
              : "Shift saved.",
      );
      S((s) => s + 1);
      void refresh();
    } catch (err) {
      E((err as Error).message);
    } finally {
      B(false);
    }
  }
  const assignable = active.filter(
    (g) => mode !== "replace" || g.id !== String(row?.guard_id),
  );
  return (
    <div className="sm">
      <div className="sm-bar">
        <div>
          <h1>Shift management</h1>
          <p>
            Community local time · Overnight shifts appear on their start date.
          </p>
        </div>
        <button
          title="Refresh"
          disabled={loading}
          onClick={() => S((s) => s + 1)}
        >
          <RefreshCw />
        </button>
        <button disabled={loading} onClick={() => open("template")}>
          <Plus />
          New shift
        </button>
        <button
          className="primary"
          disabled={loading || !active.length || !available.length}
          onClick={() => open("assign")}
        >
          <CalendarDays />
          Assign shift
        </button>
      </div>
      {error && !mode && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {loading ? (
        <p>Loading roster…</p>
      ) : (
        <>
          <div className="sm-grid">
            {data.templates.map((t) => (
              <article key={t.key} className={t.active ? "" : "sm-muted"}>
                <Clock />
                <div>
                  <b>{t.name}</b>
                  <p>
                    {hours(t)}
                    {!t.active ? " · Inactive" : ""}
                  </p>
                </div>
                <button
                  title={"Edit " + t.name}
                  onClick={() => open("template", t)}
                >
                  <Pencil />
                </button>
              </article>
            ))}
          </div>
          {(!active.length || !available.length) && !error && (
            <p>Enable at least one guard and one shift before assigning.</p>
          )}
          <section>
            <div className="sm-bar">
              <div>
                <h2>Weekly roster</h2>
                <p>
                  {fmt(week)} – {fmt(add(week, 6))} ·{" "}
                  {rows.filter((r) => r.active && r.kind === "duty").length}{" "}
                  duties
                </p>
              </div>
              <button title="Previous week" onClick={() => W(add(week, -7))}>
                <ChevronLeft />
              </button>
              <button onClick={() => W(monday(today))}>Today</button>
              <button title="Next week" onClick={() => W(add(week, 7))}>
                <ChevronRight />
              </button>
              <input
                type="date"
                aria-label="Go to date"
                value={week}
                min="2000-01-03"
                max="2099-12-31"
                onChange={(e) => {
                  if (e.target.value && e.target.validity.valid)
                    W(monday(e.target.value));
                }}
              />
              <select
                aria-label="Filter guard"
                value={filter}
                onChange={(e) => F(e.target.value)}
              >
                <option value="">All guards</option>
                {data.guards.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name} #{g.id}
                  </option>
                ))}
              </select>
              <label>
                <input
                  type="checkbox"
                  checked={history}
                  onChange={(e) => H(e.target.checked)}
                />{" "}
                Include cancelled
              </label>
            </div>
            {!rows.length ? (
              <p className="sm-empty">
                No assignments for this week and guard selection.
              </p>
            ) : (
              rows.map((r) => (
                <div
                  className={"sm-duty " + (!r.active ? "sm-muted" : "")}
                  key={r.id}
                >
                  <strong>{fmt(r.day)}</strong>
                  <div>
                    {name(r.guard_id)?.name} #{r.guard_id}
                    {!name(r.guard_id)?.active ? " · Disabled" : ""}
                  </div>
                  <div>
                    <b>{r.name}</b>
                    <p>{r.kind === "off" ? "No shift starts" : hours(r)}</p>
                  </div>
                  <div>
                    {r.active ? (
                      <>
                        {r.kind === "duty" && (
                          <button
                            disabled={
                              !active.some((a) => a.id !== String(r.guard_id))
                            }
                            onClick={() => open("replace", undefined, r)}
                          >
                            Replace
                          </button>
                        )}
                        <button
                          title="Cancel assignment"
                          onClick={() => open("cancel", undefined, r)}
                        >
                          <X />
                        </button>
                      </>
                    ) : (
                      <em>Cancelled</em>
                    )}
                  </div>
                </div>
              ))
            )}
          </section>
        </>
      )}
      <dialog
        ref={dialog}
        aria-labelledby="sm-title"
        onCancel={(e) => {
          e.preventDefault();
          if (!busy) close();
        }}
      >
        {mode && (
          <form onSubmit={save}>
            <div className="sm-bar">
              <h2 id="sm-title">
                {mode === "template"
                  ? tpl
                    ? "Edit shift"
                    : "New shift"
                  : mode === "assign"
                    ? "Assign shift"
                    : mode === "replace"
                      ? "Replace guard"
                      : "Cancel assignment?"}
              </h2>
              <button
                type="button"
                disabled={busy}
                onClick={close}
                aria-label="Close"
              >
                <X />
              </button>
            </div>
            {mode === "template" && (
              <>
                {tpl && <input type="hidden" name="key" value={tpl.key} />}
                <input
                  type="hidden"
                  name="revision"
                  value={tpl?.revision || 0}
                />
                <label>
                  Shift name
                  <input
                    name="name"
                    required
                    maxLength={64}
                    defaultValue={tpl?.name}
                  />
                </label>
                <div className="sm-pair">
                  <label>
                    Start
                    <input
                      type="time"
                      required
                      name="start"
                      defaultValue={tpl?.start}
                    />
                  </label>
                  <label>
                    End
                    <input
                      required
                      type="time"
                      name="finish"
                      defaultValue={tpl?.finish}
                    />
                  </label>
                </div>
                <label>
                  Status
                  <select
                    name="active"
                    defaultValue={tpl && !tpl.active ? "0" : "1"}
                  >
                    <option value="1">Active</option>
                    <option value="0">Inactive</option>
                  </select>
                </label>
                <p>
                  Earlier end times finish the next day. Changes apply to new
                  assignments only.
                </p>
              </>
            )}
            {row && (
              <>
                <input type="hidden" name="id" value={row.id} />
                <input type="hidden" name="revision" value={row.revision} />
                <p>
                  {name(row.guard_id)?.name} · {row.day} · {row.name}{" "}
                  {row.kind === "duty" && hours(row)}
                </p>
              </>
            )}
            {(mode === "assign" || mode === "replace") && (
              <label>
                <span>
                  <UserRound />{" "}
                  {mode === "replace" ? "Replacement guard" : "Guard"}
                </span>
                <select
                  name="guard"
                  required
                  defaultValue={
                    assignable.some((g) => g.id === filter) ? filter : ""
                  }
                >
                  <option value="">Choose guard</option>
                  {assignable.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name} #{g.id}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {mode === "assign" && (
              <>
                <div className="sm-pair">
                  <label>
                    From
                    <input
                      name="from"
                      type="date"
                      required
                      min="2000-01-03"
                      max="2099-12-31"
                      value={start}
                      onChange={(e) => {
                        const v = e.target.value;
                        A(v);
                        if (v && (end < v || end > add(v, 90))) Z(add(v, 6));
                      }}
                    />
                  </label>
                  <label>
                    Through
                    <input
                      name="until"
                      type="date"
                      required
                      min={start}
                      max={start ? add(start, 90) : undefined}
                      value={end}
                      onChange={(e) => Z(e.target.value)}
                    />
                  </label>
                </div>
                <div className="sm-pair">
                  <label>
                    Weekly off
                    <select name="off" defaultValue="7">
                      {days.map((d, i) => (
                        <option key={d} value={i}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Rotation
                    <select
                      value={num}
                      onChange={(e) => C(Number(e.target.value))}
                    >
                      {[1, 2, 3, 4].map((n) => (
                        <option key={n} value={n}>
                          {n === 1 ? "Fixed shift" : n + "-week cycle"}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                {Array.from({ length: num }, (_, i) => (
                  <label key={i}>
                    {num === 1 ? "Shift" : "Week " + (i + 1)}
                    <select name="rotation" required defaultValue="">
                      <option value="">Choose shift</option>
                      {available.map((t) => (
                        <option key={t.key} value={t.key + ":" + t.revision}>
                          {t.name} · {hours(t)}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
                <p>
                  Up to 91 days. Each week starts every seven days from the
                  selected date. A weekly off prevents new starts but allows the
                  previous night’s shift to finish.
                </p>
              </>
            )}
            {error && <p role="alert">{error}</p>}
            <button className="primary" disabled={busy}>
              {busy
                ? "Saving…"
                : mode === "cancel"
                  ? "Confirm cancellation"
                  : mode === "assign"
                    ? "Save roster"
                    : mode === "replace"
                      ? "Confirm replacement"
                      : "Save shift"}
            </button>
          </form>
        )}
      </dialog>
    </div>
  );
}
