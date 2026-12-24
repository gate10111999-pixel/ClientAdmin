import { useEffect, useState, useRef, type FormEvent } from "react";
import {
  DoorOpen,
  Plus,
  Power,
  Pencil,
  History,
  RefreshCw,
  X,
} from "lucide-react";
import { request } from "./auth/api";
import "./gates.css";
const path = "/api/client/desk/gates";
const types = ["Guest", "Delivery", "Cab", "Staff", "Contractor"];
type Gate = {
  id: string;
  name: string;
  code: string;
  active: boolean;
  revision: number;
  category: string;
  direction: string;
  types: string[];
  vehicles: boolean;
  opens: string | null;
  closes: string | null;
  lat: string | null;
  lng: string | null;
  guards: string[];
};
type Guard = { name: string; id: string; active: boolean };
type Data = { gates: Gate[]; guards: Guard[] };
type EventInfo = { gate: string; code: string; time: string; type?: string };
type Visit = {
  id: number;
  name: string;
  kind: string;
  entryGate?: EventInfo;
  exitGate?: EventInfo;
};
async function read(): Promise<Data> {
  const r = await request(path);
  if (!Array.isArray(r?.data?.gates) || !Array.isArray(r?.data?.guards))
    throw Error("Check the Gate Management API.");
  return r.data;
}
export function GateChoice({ exit }: { exit: boolean }) {
  const [rows, set] = useState<Gate[]>([]),
    [id, pick] = useState(""),
    [err, fail] = useState("");
  const dir = exit ? "Exit" : "Entry";
  useEffect(() => {
    let live = true;
    read()
      .then((d) => {
        if (live)
          set(
            d.gates.filter(
              (g) => g.active && [dir, "Both"].includes(g.direction),
            ),
          );
      })
      .catch((e) => {
        if (live) fail(e.message);
      });
    return () => {
      live = false;
    };
  }, [dir]);
  const gate = rows.find((g) => g.id === id);
  return (
    <>
      <label>
        {dir} gate
        <select
          name="gate_id"
          value={id}
          onChange={(e) => pick(e.target.value)}
        >
          <option value="">Not recorded</option>
          {rows.map((g) => (
            <option key={g.id} value={g.id}>
              {g.code} · {g.name}
            </option>
          ))}
        </select>
      </label>
      {err && <p role="alert">Gate list unavailable. {err}</p>}
      {!exit && gate && (
        <label>
          Visitor type
          <select key={id} name="visitor_type" required defaultValue="">
            <option value="">Select type</option>
            {gate.types.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
      )}
    </>
  );
}
function encode(g: Gate) {
  return {
    id: g.id,
    revision: String(g.revision),
    name: g.name,
    code: g.code,
    category: g.category,
    direction: g.direction,
    types: g.types.join(","),
    guards: g.guards.join(","),
    active: g.active ? "1" : "0",
    vehicles: g.vehicles ? "1" : "0",
    opens: g.opens || "",
    closes: g.closes || "",
    lat: g.lat ?? "",
    lng: g.lng ?? "",
  };
}
export default function GateManager({
  items,
  refresh,
}: {
  items: Visit[];
  refresh: () => Promise<void>;
}) {
  const [data, set] = useState<Data>({ gates: [], guards: [] }),
    [loading, L] = useState(true),
    [busy, B] = useState(false),
    [error, E] = useState(""),
    [note, N] = useState("");
  const [q, Q] = useState(""),
    [filter, F] = useState("All"),
    [dir, D] = useState("All"),
    [selected, S] = useState<Gate>(),
    [mode, M] = useState(""),
    [custom, C] = useState(false),
    [key, K] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  async function load() {
    L(true);
    E("");
    try {
      set(await read());
    } catch (e) {
      E((e as Error).message);
    } finally {
      L(false);
    }
  }
  useEffect(() => {
    void load();
  }, []);
  const events = items
    .filter((r) => r.kind === "Visitors")
    .flatMap((r) =>
      [r.entryGate, r.exitGate].flatMap((ev, i) =>
        ev
          ? [{ ...ev, name: r.name, kind: i ? "Exit" : "Entry", id: r.id }]
          : [],
      ),
    )
    .sort((a, b) => b.time.localeCompare(a.time));
  const rows = data.gates.filter(
    (g) =>
      (filter === "All" || g.active === (filter === "Active")) &&
      (dir === "All" || dir === g.direction) &&
      [g.name, g.code, g.category]
        .join(" ")
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );
  function open(m: string, g?: Gate) {
    S(g);
    M(m);
    C(!!g?.opens);
    K((k) => k + 1);
    E("");
    N("");
    dialog.current?.showModal();
  }
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const f = new FormData(e.currentTarget);
    const body: Record<string, string> = {};
    f.forEach((v, k) => (body[k] = String(v).trim()));
    body.types = f.getAll("types").join(",");
    body.guards = f.getAll("guards").join(",");
    if (selected) {
      body.id = selected.id;
      body.revision = String(selected.revision);
    }
    B(true);
    E("");
    try {
      const result = await request(
        path,
        mode === "toggle" && selected
          ? encode({ ...selected, active: !selected.active })
          : body,
      );
      if (!result?.success)
        throw Error("Save not confirmed. Refresh the list.");
      dialog.current?.close();
      M("");
      N("Gate saved.");
      await load();
      await refresh();
    } catch (err) {
      E((err as Error).message);
    } finally {
      B(false);
    }
  }
  const g = selected;
  const count = data.gates.filter((g) => g.active).length;
  return (
    <div className="gm">
      <div className="gm-head">
        <div>
          <h1>Gate management</h1>
          <p>
            {count} active · {data.gates.length - count} inactive
          </p>
        </div>
        <button
          title="Refresh"
          disabled={loading}
          onClick={() => {
            void load();
            void refresh();
          }}
        >
          <RefreshCw />
        </button>
        <button
          className="primary"
          disabled={loading}
          onClick={() => open("edit")}
        >
          <Plus />
          Add gate
        </button>
      </div>
      <div className="gm-tools">
        <input
          type="search"
          aria-label="Search gates"
          placeholder="Search name, code or category"
          value={q}
          onChange={(e) => Q(e.target.value)}
        />
        <select
          aria-label="Gate status"
          value={filter}
          onChange={(e) => F(e.target.value)}
        >
          <option value="All">All statuses</option>
          <option>Active</option>
          <option>Inactive</option>
        </select>
        <select
          aria-label="Direction"
          value={dir}
          onChange={(e) => D(e.target.value)}
        >
          <option value="All">All directions</option>
          <option>Entry</option>
          <option>Exit</option>
          <option>Both</option>
        </select>
      </div>
      {note && <p role="status">{note}</p>}
      {error && !mode && <p role="alert">{error}</p>}
      {loading ? (
        <p>Loading gates…</p>
      ) : !rows.length && !error ? (
        <article>
          {data.gates.length
            ? "No matching gates."
            : "Add your first gate to start recording entries and exits."}
        </article>
      ) : null}
      <div className="gm-grid">
        {rows.map((r) => (
          <article key={r.id}>
            <div className="gm-row">
              <i>
                <DoorOpen />
              </i>
              <div>
                <small>
                  {r.code} · {r.category}
                </small>
                <h2>{r.name}</h2>
              </div>
              <em className={r.active ? "Active" : ""}>
                {r.active ? "Active" : "Inactive"}
              </em>
            </div>
            <p>
              {r.direction === "Both" ? "Entry & exit" : r.direction} ·{" "}
              {r.opens
                ? r.opens +
                  " – " +
                  r.closes +
                  (r.opens > (r.closes || "") ? " (+1 day)" : "")
                : "24 hours"}{" "}
              · {r.vehicles ? "Vehicles allowed" : "Pedestrians only"}
            </p>
            <div className="gm-tags">
              {r.direction !== "Exit" &&
                r.types.map((t) => <span key={t}>{t}</span>)}
            </div>
            <div className="gm-row gm-bottom">
              <div>
                {r.guards.length} assigned guards ·{" "}
                {
                  events.filter((e) => e.gate === r.id && e.kind === "Entry")
                    .length
                }{" "}
                entries
              </div>
              <button
                title="History"
                aria-label={"History " + r.name}
                onClick={() => open("history", r)}
              >
                <History />
              </button>
              <button
                title="Edit"
                aria-label={"Edit " + r.name}
                onClick={() => open("edit", r)}
              >
                <Pencil />
              </button>
              <button
                className={r.active ? "gm-off" : ""}
                title={r.active ? "Deactivate" : "Activate"}
                aria-label={(r.active ? "Deactivate " : "Activate ") + r.name}
                onClick={() => open("toggle", r)}
              >
                <Power />
              </button>
            </div>
          </article>
        ))}
      </div>
      <p>
        History includes only visits recorded with a gate. Hours and vehicle
        rules are for staff reference.
      </p>
      <dialog
        ref={dialog}
        aria-labelledby="gm-title"
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
        onClose={() => {
          M("");
          E("");
        }}
      >
        <div className="gm-row">
          <h2 id="gm-title">
            {mode === "history"
              ? "Visit history · " + g?.name
              : mode === "toggle"
                ? (g?.active ? "Deactivate " : "Activate ") + g?.name + "?"
                : g
                  ? "Edit gate"
                  : "Add gate"}
          </h2>
          <button
            aria-label="Close"
            disabled={busy}
            onClick={() => dialog.current?.close()}
          >
            <X />
          </button>
        </div>
        {mode === "history" ? (
          <>
            {!events.some((ev) => ev.gate === g?.id) && (
              <p>No visits logged for this gate.</p>
            )}
            {events
              .filter((ev) => ev.gate === g?.id)
              .map((ev) => (
                <div key={ev.id + ev.kind} className="gm-row gm-bottom">
                  <div>
                    <strong>{ev.name}</strong>
                    <p>
                      {new Date(ev.time).toLocaleString()} · {ev.code}
                    </p>
                  </div>
                  {ev.type} · {ev.kind}
                </div>
              ))}
          </>
        ) : (
          <form key={key} onSubmit={save}>
            {mode === "toggle" ? (
              <p>
                {g?.active
                  ? "This gate will no longer appear in visitor check-in or checkout. Existing assignments and history are retained."
                  : "This gate will be selectable for its configured direction."}
              </p>
            ) : (
              <>
                <div className="gm-pair">
                  <label>
                    Gate name
                    <input
                      name="name"
                      required
                      maxLength={100}
                      defaultValue={g?.name}
                      placeholder="Main entrance"
                    />
                  </label>
                  <label>
                    Gate code
                    <input
                      name="code"
                      required
                      maxLength={32}
                      pattern="[A-Za-z0-9][A-Za-z0-9_\x2D]{0,31}"
                      defaultValue={g?.code}
                      placeholder="GATE-001"
                    />
                  </label>
                  <label>
                    Direction
                    <select
                      name="direction"
                      defaultValue={g?.direction || "Both"}
                    >
                      <option>Both</option>
                      <option>Entry</option>
                      <option>Exit</option>
                    </select>
                  </label>
                  <label>
                    Category
                    <select name="category" defaultValue={g?.category}>
                      <option>Main</option>
                      <option>Service</option>
                      <option>Emergency</option>
                    </select>
                  </label>
                  <label>
                    Vehicle access
                    <select
                      name="vehicles"
                      defaultValue={g?.vehicles ? "1" : "0"}
                    >
                      <option value="0">Pedestrians only</option>
                      <option value="1">Vehicles allowed</option>
                    </select>
                  </label>
                  <label>
                    Status
                    <select
                      name="active"
                      defaultValue={g && !g.active ? "0" : "1"}
                    >
                      <option value="1">Active</option>
                      <option value="0">Inactive</option>
                    </select>
                  </label>
                </div>
                <fieldset>
                  <legend>Allowed visitors at entry</legend>
                  {types.map((t) => (
                    <label key={t}>
                      <input
                        name="types"
                        type="checkbox"
                        defaultChecked={!g || g.types.includes(t)}
                        value={t}
                      />
                      {t}
                    </label>
                  ))}
                </fieldset>
                <label>
                  Operating hours · local time
                  <select
                    value={custom ? "custom" : "all"}
                    onChange={(e) => C(e.target.value === "custom")}
                  >
                    <option value="all">24 hours</option>
                    <option value="custom">Custom hours</option>
                  </select>
                </label>
                {custom && (
                  <div className="gm-pair">
                    <label>
                      Opens
                      <input
                        type="time"
                        required
                        name="opens"
                        defaultValue={g?.opens || ""}
                      />
                    </label>
                    <label>
                      Closes
                      <input
                        type="time"
                        required
                        name="closes"
                        defaultValue={g?.closes || ""}
                      />
                    </label>
                  </div>
                )}
                <div className="gm-pair">
                  <label>
                    Latitude (optional)
                    <input
                      name="lat"
                      type="number"
                      step="any"
                      min="-90"
                      max="90"
                      defaultValue={g?.lat ?? ""}
                    />
                  </label>
                  <label>
                    Longitude (optional)
                    <input
                      name="lng"
                      type="number"
                      step="any"
                      min="-180"
                      max="180"
                      defaultValue={g?.lng ?? ""}
                    />
                  </label>
                </div>
                <fieldset>
                  <legend>Assigned guards</legend>
                  {!data.guards.length && <p>No guard accounts yet.</p>}
                  {data.guards.map((a) => (
                    <label key={a.id}>
                      <input
                        type="checkbox"
                        name="guards"
                        value={a.id}
                        disabled={!a.active && !g?.guards.includes(a.id)}
                        defaultChecked={g?.guards.includes(a.id)}
                      />
                      {a.name} #{a.id}
                      {!a.active ? " (disabled)" : ""}
                    </label>
                  ))}
                </fieldset>
              </>
            )}
            {error && <p role="alert">{error}</p>}
            <button className="primary" disabled={busy}>
              {busy ? "Saving…" : mode === "toggle" ? "Confirm" : "Save gate"}
            </button>
          </form>
        )}
      </dialog>
    </div>
  );
}
