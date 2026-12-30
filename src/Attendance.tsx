import { useState, useEffect, useRef, type FormEvent } from "react";
import { Settings, RefreshCw, Download, X } from "lucide-react";
import { request } from "./auth/api";
import "./attendance.css";
const path = "/api/client/desk/attendance";
type Row = {
  id: number;
  day: string;
  guardId: number;
  guard: string;
  shift: string;
  time: string;
  gate: string | null;
  zone: string;
  status: string;
  late: number;
  in: number | null;
  out: number | null;
  seconds: number | null;
  photo: boolean;
  distance: number | null;
  correction: { actor: number; reason: string } | null;
};
type Data = {
  site: number;
  guards: number;
  rows: Row[];
  from: string;
  until: string;
  policy: {
    revision: number;
    zone: string;
    early: number;
    grace: number;
    radius: number;
    gps: boolean;
    selfie: boolean;
    mandatory: boolean;
    allowEarly: boolean;
  };
};
const stamp = (t: number | null, z: string) =>
  t
    ? new Date(t * 1000).toLocaleString("en-GB", {
        timeZone: z,
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      })
    : "—";
const duration = (s: number | null) =>
  s === null
    ? "—"
    : Math.floor(s / 3600) +
      "h " +
      String(Math.floor((s % 3600) / 60)).padStart(2, "0") +
      "m";
const unique = (rows: Row[]) => new Set(rows.map((r) => r.guardId)).size;
function csv(rows: Row[]) {
  const lines = [
    [
      "Shift date",
      "Guard ID",
      "Guard",
      "Gate at check-in",
      "Shift",
      "Scheduled",
      "Time zone",
      "In",
      "Out",
      "Recorded hours",
      "Status",
      "Late minutes",
      "Admin corrected",
    ],
    ...rows.map((r) => [
      r.day,
      r.guardId,
      r.guard,
      r.gate || "",
      r.shift,
      r.time,
      r.zone,
      stamp(r.in, r.zone),
      stamp(r.out, r.zone),
      duration(r.seconds),
      r.status,
      r.late,
      r.correction ? "Yes" : "No",
    ]),
  ];
  const text = lines
    .map((l) =>
      l
        .map(
          (v) =>
            '"' +
            (/^[\s=+@-]/.test(String(v)) ? "'" : "") +
            String(v).replaceAll('"', '""') +
            '"',
        )
        .join(","),
    )
    .join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(["\uFEFF" + text], { type: "text/csv;charset=utf-8" }),
  );
  a.download = "Guard-duty.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
export default function Attendance() {
  const [query, Q] = useState(""),
    [live, V] = useState(false),
    [seq, S] = useState(0),
    [error, E] = useState(""),
    [data, D] = useState<Data>(),
    [loading, L] = useState(true),
    [busy, B] = useState(false),
    [search, F] = useState(""),
    [status, H] = useState(""),
    [gate, G] = useState(""),
    [row, R] = useState<Row>(),
    [msg, M] = useState("");
  const [mode, setMode] = useState("verified");
  const [notice, setNotice] = useState("");
  const [site, setSite] = useState<number>();
  const modal = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    let ok = true;
    function load() {
      L(true);
      E("");
      request(path + (live ? "?live=1" : query))
        .then((r) => {
          if (!Array.isArray(r?.data?.rows))
            throw Error("Check the attendance API.");
          if (ok) D(r.data);
        })
        .catch((e) => {
          if (ok) {
            D(undefined);
            E(e.message);
          }
        })
        .finally(() => {
          if (ok) L(false);
        });
    }
    load();
    const timer = live ? setInterval(load, 60000) : undefined;
    return () => {
      ok = false;
      clearInterval(timer);
    };
  }, [query, live, seq]);
  function reset() {
    F("");
    H("");
    G("");
  }
  function dates(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    Q("?from=" + f.get("from") + "&until=" + f.get("until"));
    S(seq + 1);
    reset();
  }
  const p = data?.policy;
  const rows = (data?.rows ?? []).filter(
    (r) =>
      (!gate || gate === r.gate) &&
      [r.guard, r.guardId, r.shift]
        .join(" ")
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  const view = rows.filter(
    (r) => !status || (status === "Late" ? r.late > 0 : status === r.status),
  );
  function show(r?: Row) {
    R(r);
    setSite(data?.site);
    setMode("verified");
    setNotice("");
    M("");
    modal.current?.showModal();
  }
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!p || busy) return;
    const f = new FormData(e.currentTarget),
      body: Record<string, string> = {};
    f.forEach((v, k) => (body[k] = String(v).trim()));
    if (row) {
      body.shift_id = String(row.id);
      if (!site || !row.in || row.out != null) return M("Refresh this report before closing duty.");
      if (!body.reason) return M("Enter a reason.");
      body.site = String(site);
      body.checked_in = String(row.in);
      body.guard = String(row.guardId);
      body.mode = mode;
      if (mode === "verified") {
        const end = Math.floor(new Date(body.out).getTime() / 1000);
        if (!Number.isFinite(end) || end <= row.in || end > row.in + 129600 || end > Date.now()/1000)
          return M("Choose a past time within 36 hours after check-in.");
        body.out = String(end);
      }
      const when = mode === "now" ? "now" : stamp(Number(body.out),row.zone)+" ("+row.zone+")";
      if (!window.confirm("Close duty for "+row.guard+" at "+(row.gate||"the gate")+" "+when+"? This ends the current duty and records your reason.")) return;
    } else body.revision = String(p.revision);
    B(true);
    M("");
    try {
      const result = await request(path + (row ? "/close" : "/settings"), body);
      if (!result?.success) throw Error("Save not confirmed.");
      if (row) setNotice("Duty closed for "+row.guard+" · shift #"+row.id);
      modal.current?.close();
      S((s) => s + 1);
    } catch (e) {
      M((e as Error).message);
    } finally {
      B(false);
    }
  }
  return (
    <div className="at">
      <div className="at-bar">
        <div>
          <h1>Guard attendance</h1>
          <p>
            {data?.guards ?? "—"} active guard accounts · {p?.zone}
          </p>
        </div>
        <button disabled={loading} onClick={() => S(seq + 1)} title="Refresh">
          <RefreshCw />
        </button>
        <button disabled={!data || loading} onClick={() => show()}>
          <Settings />
          Settings
        </button>
        <button
          className="primary"
          disabled={!view.length || loading}
          onClick={() => csv(view)}
        >
          <Download />
          CSV
        </button>
      </div>
      <div className="at-bar">
        <button
          aria-pressed={!live}
          onClick={() => {
            V(false);
            reset();
          }}
        >
          Duty report
        </button>
        <button
          aria-pressed={live}
          onClick={() => {
            V(true);
            reset();
          }}
        >
          Open duties
        </button>
        {!live && (
          <form key={(data?.from || "") + seq} onSubmit={dates}>
            <input
              aria-label="From date"
              name="from"
              type="date"
              required
              defaultValue={data?.from}
            />
            <input
              aria-label="Through date"
              name="until"
              type="date"
              required
              defaultValue={data?.until}
            />
            <button>Apply</button>
          </form>
        )}
      </div>
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert">{error}</p>}
      {loading ? (
        <p>Loading attendance…</p>
      ) : (
        data && (
          <>
            <p>
              {live
                ? "All open check-ins including previous nights · Refreshes every minute"
                : "By shift start date · Up to 31 days · " +
                  (p?.mandatory
                    ? "Attendance required"
                    : "Optional attendance · Missing records are not counted as absence")}
            </p>
            <div className="at-stats">
              {[
                ["Checked in", unique(rows.filter((r) => r.in))],
                ["On duty", unique(rows.filter((r) => r.status === "On duty"))],
                ["Late shifts", rows.filter((r) => r.late).length],
                [
                  "Missed checkout",
                  rows.filter((r) => r.status === "Missed checkout").length,
                ],
                ...(!live
                  ? [
                      [
                        "Absent shifts",
                        rows.filter((r) => r.status === "Absent").length,
                      ],
                      [
                        "Weekly off",
                        rows.filter((r) => r.status === "Weekly off").length,
                      ],
                    ]
                  : []),
              ].map(([label, n]) => (
                <article key={label}>
                  {label}
                  <strong>{n}</strong>
                </article>
              ))}
            </div>
            <section>
              <div className="at-bar">
                <input
                  type="search"
                  placeholder="Guard, ID or shift"
                  aria-label="Search guard"
                  value={search}
                  onChange={(e) => F(e.target.value)}
                />
                <select
                  aria-label="Filter gate"
                  value={gate}
                  onChange={(e) => G(e.target.value)}
                >
                  <option value="">All gates</option>
                  {Array.from(
                    new Set(data.rows.map((r) => r.gate).filter(Boolean)),
                  ).map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
                <select
                  aria-label="Filter status"
                  value={status}
                  onChange={(e) => H(e.target.value)}
                >
                  <option value="">All statuses</option>
                  {Array.from(
                    new Set(["Late", ...data.rows.map((r) => r.status)]),
                  ).map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
                <strong>
                  {view.length} shifts ·{" "}
                  {duration(view.reduce((s, r) => s + (r.seconds || 0), 0))}{" "}
                  completed
                </strong>
              </div>
              {!view.length ? (
                <p className="at-empty">
                  No matching shifts. Check the roster and filters.
                </p>
              ) : (
                <div className="table">
                  <table>
                    <thead>
                      <tr>
                        {[
                          "Guard / date",
                          "Shift",
                          "Gate at check-in",
                          "In",
                          "Out",
                          "Recorded",
                          "Status",
                          "",
                        ].map((t) => (
                          <th key={t}>{t}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {view.map((r) => (
                        <tr key={r.id}>
                          <td>
                            <b>
                              {r.guard} #{r.guardId}
                            </b>
                            <span>{r.day}</span>
                          </td>
                          <td>
                            {r.shift}
                            <span>{r.time}</span>
                          </td>
                          <td>{r.gate || "—"}</td>
                          <td>{stamp(r.in, r.zone)}</td>
                          <td>
                            {stamp(r.out, r.zone)}
                            {r.correction && <span>Corrected</span>}
                          </td>
                          <td>{duration(r.seconds)}</td>
                          <td>
                            <em
                              className={
                                r.out || r.status === "On duty" ? "Active" : ""
                              }
                            >
                              {r.status}
                            </em>
                            {r.late > 0 && <span>Late {r.late} min</span>}
                          </td>
                          <td>
                            {r.in && (
                              <button type="button" onClick={() => show(r)}
                                  style={r.out == null ? {background:"#006858",color:"white",padding:"9px 14px",borderRadius:10,whiteSpace:"nowrap"} : undefined}>
                                  {r.out == null ? "Close duty" : "Details"}
                                </button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
            <p>
              On duty means checked in with no checkout. After 15 minutes past
              shift end, an open shift is flagged for review. Hours use
              completed punches without break deductions.
            </p>
          </>
        )
      )}
      <dialog
        ref={modal}
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
        onClose={() => R(undefined)}
      >
        <div className="at-bar">
          <h2>{row ? row.guard : "Attendance settings"}</h2>
          <button
            disabled={busy}
            aria-label="Close"
            onClick={() => modal.current?.close()}
          >
            <X />
          </button>
        </div>
        {row ? (
          <>
            <p>
              {row.day} · {row.time} · {row.zone}
            </p>
            <b>{row.gate}</b>
            <p>
              {row.distance === null
                ? "GPS not required"
                : row.distance + " m from gate at check-in"}
            </p>
            {row.photo && (
              <img alt="Check-in selfie" src={path + "/proof/" + row.id} />
            )}
            {row.correction && (
              <p>
                Admin #{row.correction.actor} · {row.correction.reason}
              </p>
            )}
            {row.in != null && row.out == null && (
              <form key={row.id} onSubmit={save}>
                <strong>Close duty · Shift #{row.id}</strong>
                <p>Checked in {stamp(row.in,row.zone)} ({row.zone})</p>
                <p>Closing ends duty even before the scheduled shift ends. Verify the guard has finished.</p>
                <label>Checkout time
                  <select disabled={busy} value={mode} onChange={e=>setMode(e.target.value)}>
                    <option value="verified">Enter verified time</option>
                    {Date.now()/1000 <= row.in + 129600 && <option value="now">Close now · server time</option>}
                  </select>
                </label>
                {mode === "verified" && <label>
                  Verified checkout · browser time ({Intl.DateTimeFormat().resolvedOptions().timeZone})
                  <input required type="datetime-local" name="out" step="1" disabled={busy}/>
                  <small>Within 36 hours of check-in. Use the actual time the guard finished.</small>
                </label>}
                <label>
                  Reason
                  <input required name="reason" maxLength={200} />
                </label>
                <button className="primary" disabled={busy}>
                  {busy ? "Closing…" : "Confirm checkout"}
                </button>
              </form>
            )}
          </>
        ) : (
          p && (
            <form key={p.revision} onSubmit={save}>
              <label>
                Community time zone
                <input required name="zone" defaultValue={p.zone} />
              </label>
              <div className="at-grid">
                {(["early", "grace", "radius"] as const).map((k, i) => (
                  <label key={k}>
                    {
                      [
                        "Early entry (min)",
                        "Late grace (min)",
                        "GPS radius (m)",
                      ][i]
                    }
                    <input
                      name={k}
                      type="number"
                      required
                      min={i === 2 ? 10 : 0}
                      max={[180, 120, 5000][i]}
                      defaultValue={p[k]}
                    />
                  </label>
                ))}
                {(["gps", "selfie", "allowEarly", "mandatory"] as const).map(
                  (k, i) => (
                    <label key={k}>
                      {
                        [
                          "GPS required",
                          "Selfie required",
                          "Allow early checkout",
                          "Attendance required",
                        ][i]
                      }
                      <select name={k} defaultValue={p[k] ? "1" : "0"}>
                        <option value="1">Yes</option>
                        <option value="0">No</option>
                      </select>
                    </label>
                  ),
                )}
              </div>
              <p>
                Enable required attendance after guards can check in. GPS
                requires gate coordinates. Required attendance marks missed
                shifts absent after they end.
              </p>
              <button className="primary" disabled={busy}>
                Save settings
              </button>
            </form>
          )
        )}
        {msg && <p role="alert">{msg}</p>}
      </dialog>
    </div>
  );
}
