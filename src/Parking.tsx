import { useState, useEffect, useRef } from "react";
import { request } from "./auth/api";
import "./parking.css";
type Kind = "car" | "bike";
type Vehicle = {
  id: number;
  revision: number;
  plate: string;
  kind: Kind;
  owner: string | null;
  flat: string;
  state: string;
  inside: boolean;
  active: boolean;
  slot: string | null;
};
type Desk = {
  site: number;
  zone: string;
  items: Vehicle[];
  slots: { id: number; label: string; kind: Kind; free: boolean }[];
  history: {
    plate: string;
    time: string;
    action: string;
    gate: number | null;
    slot: string | null;
  }[];
};
const url = "/api/client/desk/parking";
const label = { car: "Car", bike: "Two-wheeler" };
const verbs: Record<string, string> = {
  entry: "Entered",
  exit: "Exited",
  register: "Requested",
  approve: "Approved and assigned",
  approve_only: "Approved without a slot",
  assign: "Slot assigned",
  reject: "Rejected",
  cancel: "Cancelled",
  revoke: "Revoked",
};
export default function Parking() {
  const [desk, set] = useState<Desk>(),
    [busy, wait] = useState(false),
    [tab, select] = useState("Vehicles"),
    [query, search] = useState(""),
    [filter, show] = useState("Active"),
    [note, say] = useState(""),
    [error, fail] = useState("");
  const lock = useRef(false);
  async function load(body?: Record<string, string>) {
    if (lock.current) return;
    lock.current = true;
    wait(true);
    say("");
    fail("");
    let saved = false;
    try {
      if (body && desk) {
        await request(url, { ...body, site: String(desk.site) });
        saved = true;
      }
      const data: Desk = (await request(url)).data;
      set(data);
      if (saved)
        say(body?.op === "slot" ? "Parking slot created." : "Vehicle updated.");
      return true;
    } catch (e) {
      fail(
        saved
          ? "Saved. Refresh to load the updated list."
          : e instanceof Error
            ? e.message
            : "Unable to load parking. Try again.",
      );
      if (saved) set(undefined);
      return false;
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  useEffect(() => {
    void load();
  }, []);
  const vehicles = desk?.items ?? [],
    slots = desk?.slots ?? [],
    pending = vehicles.filter((v) => v.state === "Pending").length;
  const matches = (s: string) =>
    s
      .toLowerCase()
      .replace(/[ -]/g, "")
      .includes(query.trim().toLowerCase().replace(/[ -]/g, ""));
  const visible = vehicles.filter(
    (v) =>
      (filter === "All" ||
        (filter === "Active"
          ? ["Approved", "Pending"].includes(v.state)
          : filter === "Inside"
            ? v.inside
            : v.state === filter)) &&
      [v.plate, v.owner, v.flat, v.slot].some((value) => matches(value ?? "")),
  );
  const history = desk?.history.filter((e) => matches(e.plate)) ?? [];
  function act(v: Vehicle, op: string, slot = "") {
    const choice = slots.find((s) => String(s.id) === slot);
    const who = [v.plate, v.owner, v.flat].filter(Boolean).join(" · ");
    if ((op === "approve" || op === "assign") && !choice) return;
    const text =
      op === "approve_only"
        ? "Approve gate access without reserving a slot for " + who + "?"
        : op === "approve" || op === "assign"
          ? (op === "approve" ? "Approve and assign " : "Assign ") +
            choice?.label +
            " to " +
            who +
            "?"
          : op === "reject"
            ? "Reject " + who + "?"
            : "Revoke gate access for " +
              who +
              (v.slot ? " and release " + v.slot : "") +
              "?";
    if (window.confirm(text))
      void load({ op, slot, id: String(v.id), revision: String(v.revision) });
  }
  return (
    <section className="pkDesk" aria-busy={busy}>
      <div className="pkRow">
        <div>
          <h1>Vehicle parking</h1>
          <p>
            Find a resident by plate number. Approve gate access with or without
            a parking slot.
          </p>
        </div>
        <button disabled={busy} onClick={() => void load()}>
          {busy ? "Updating…" : "Refresh"}
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {note && <p role="status">{note}</p>}
      {desk && (
        <>
          <div className="pkStats">
            {[
              [pending, "Awaiting approval"],
              [slots.filter((s) => s.free).length, "Unassigned slots"],
              [vehicles.filter((v) => v.inside).length, "Vehicles inside"],
            ].map(([n, l]) => (
              <div key={l}>
                <b>{n}</b>
                {l}
              </div>
            ))}
          </div>
          <div className="pkRow">
            <div className="pkTools">
              {["Vehicles", "Slots", "Activity"].map((t) => (
                <button
                  key={t}
                  aria-pressed={tab === t}
                  onClick={() => {
                    select(t);
                    search("");
                    say("");
                  }}
                >
                  {t}
                </button>
              ))}
            </div>
            {tab !== "Slots" && (
              <div className="pkTools">
                <input
                  aria-label="Search parking"
                  placeholder={
                    tab === "Activity"
                      ? "Vehicle number"
                      : "Plate or last 4 digits, name, flat"
                  }
                  value={query}
                  onChange={(e) => search(e.target.value)}
                />
                {tab === "Vehicles" && (
                  <select
                    aria-label="Vehicle status"
                    value={filter}
                    onChange={(e) => show(e.target.value)}
                  >
                    {[
                      "Active",
                      "Pending",
                      "Approved",
                      "Inside",
                      "Rejected",
                      "Revoked",
                      "Cancelled",
                      "All",
                    ].map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                )}
              </div>
            )}
          </div>
          {tab === "Slots" ? (
            <>
              <form
                className="pkBox pkTools"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const f = e.currentTarget;
                  const d = new FormData(f);
                  if (
                    await load({
                      op: "slot",
                      label: String(d.get("label")).trim(),
                      kind: String(d.get("kind")),
                    })
                  )
                    f.reset();
                }}
              >
                <label>
                  Block, level and slot
                  <input
                    required
                    name="label"
                    maxLength={32}
                    placeholder="A-B1-012"
                  />
                </label>
                <label>
                  Vehicle type
                  <select name="kind">
                    <option value="car">Car</option>
                    <option value="bike">Two-wheeler</option>
                  </select>
                </label>
                <button className="pkPrimary" disabled={busy}>
                  Create slot
                </button>
              </form>
              <div className="pkGrid">
                {slots.map((s) => (
                  <div className="pkBox" key={s.id}>
                    <b>{s.label}</b>
                    <p>{label[s.kind]}</p>
                    <strong>
                      {s.free
                        ? "Available"
                        : vehicles.find((v) => v.slot === s.label)?.plate}
                    </strong>
                  </div>
                ))}
              </div>
              {!slots.length && (
                <p>Create a slot above to start allocating vehicles.</p>
              )}
            </>
          ) : tab === "Vehicles" ? (
            <>
              {!slots.length && (
                <p className="pkBox">
                  No slots set up. You can approve vehicles now and assign slots
                  later.
                </p>
              )}
              {!visible.length && (
                <p>
                  No matching vehicles. Residents can register from My vehicles.
                </p>
              )}
              {visible.map((v) => {
                const free = slots.filter((s) => s.kind === v.kind && s.free);
                return (
                  <article
                    className="pkBox pkRow"
                    key={v.id + "-" + v.revision}
                  >
                    <div>
                      <b>{v.plate}</b> · {label[v.kind]}
                      <p>{[v.flat, v.owner].filter(Boolean).join(" · ")}</p>
                    </div>
                    <div>
                      <strong>{v.state}</strong>
                      {v.state === "Approved" && (
                        <p>
                          {v.slot ?? "No assigned slot"} ·{" "}
                          {v.inside ? "Inside" : "Outside"}
                        </p>
                      )}
                    </div>
                    {(v.state === "Pending" ||
                      (v.state === "Approved" &&
                        !v.slot &&
                        !v.inside &&
                        v.active)) && (
                      <div className="pkTools">
                        {v.state === "Pending" &&
                          (v.active ? (
                            <button
                              className="pkPrimary"
                              disabled={busy}
                              onClick={() => act(v, "approve_only")}
                            >
                              Approve without slot
                            </button>
                          ) : (
                            <span>Membership inactive</span>
                          ))}
                        {v.active && free.length > 0 && (
                          <form
                            className="pkTools"
                            onSubmit={(e) => {
                              e.preventDefault();
                              act(
                                v,
                                v.state === "Pending" ? "approve" : "assign",
                                String(
                                  new FormData(e.currentTarget).get("slot"),
                                ),
                              );
                            }}
                          >
                            <select
                              name="slot"
                              aria-label={"Slot for " + v.plate}
                              required
                              defaultValue=""
                            >
                              <option value="">Choose slot</option>
                              {free.map((s) => (
                                <option key={s.id} value={s.id}>
                                  {s.label}
                                </option>
                              ))}
                            </select>
                            <button disabled={busy}>
                              {v.state === "Pending"
                                ? "Approve & assign"
                                : "Assign slot"}
                            </button>
                          </form>
                        )}
                        {v.state === "Pending" && (
                          <button
                            disabled={busy}
                            onClick={() => act(v, "reject")}
                          >
                            Reject
                          </button>
                        )}
                      </div>
                    )}
                    {v.state === "Approved" &&
                      (v.inside ? (
                        <span>Exit before revoking</span>
                      ) : (
                        <button
                          disabled={busy}
                          onClick={() => act(v, "revoke")}
                        >
                          Revoke access
                        </button>
                      ))}
                  </article>
                );
              })}
            </>
          ) : (
            <>
              <p>Latest 100 events · {desk.zone}</p>
              {!history.length && <p>No matching activity.</p>}
              {history.map((e, i) => (
                <div className="pkBox pkRow" key={i}>
                  <b>{e.plate}</b>
                  <strong>{verbs[e.action]}</strong>
                  <span>
                    {e.slot}
                    {e.gate ? " · Gate #" + e.gate : ""}
                  </span>
                  <time>{e.time}</time>
                </div>
              ))}
            </>
          )}
        </>
      )}
    </section>
  );
}
