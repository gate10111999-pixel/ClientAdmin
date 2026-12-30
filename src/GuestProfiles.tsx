import { useState } from "react";
import { request } from "./auth/api";
import "./guest-profiles.css";

type Member = {
  id: number;
  name: string;
  member_type: string;
  ends_on: string | null;
  must_change_password: number;
};
type Rules = Record<string, string>;
type Flat = {
  id: number;
  number: string;
  block: string;
  floor: string;
  mode: string | null;
  revision: number | null;
  rules: Rules;
  members: Member[];
};
type Data = {
  units: Flat[];
  choices: Record<string, Record<string, string[]>>;
};
const modes: Rules = {
  self_occupied: "Owner family",
  rented: "Tenant family",
  shared: "Individual roommates",
  owner_pg: "Owner family + paying guests",
  families: "Two families",
  vacant: "Vacant",
};
const groups: Rules = {
  home: "Household",
  person: "Individual",
  A: "Family A",
  B: "Family B",
};
const path = "/api/client/desk/guest-profile";

export default function GuestProfiles() {
  const [data, setData] = useState<Data>(),
    [flat, setFlat] = useState<Flat>(),
    [mode, setMode] = useState(""),
    [rules, setRules] = useState<Rules>({}),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  function choose(f?: Flat) {
    setFlat(f);
    setMode(f?.mode ?? "");
    setRules(
      Object.fromEntries(
        (f?.members ?? [])
          .map((m) => [String(m.id), f?.rules[m.id] ?? ""])
          .filter((pair) => pair[1]),
      ),
    );
    setMessage("");
  }
  async function load(save = false) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    let saved = false;
    try {
      if (save && flat) {
        await request(path, {
          unit: String(flat.id),
          revision: String(flat.revision ?? 0),
          mode,
          rules: JSON.stringify(rules),
        });
        saved = true;
      }
      const next: Data = (await request(path)).data;
      setData(next);
      choose(next.units.find((f) => f.id === flat?.id));
      if (saved) setMessage("Approval settings saved.");
    } catch (err) {
      setMessage(
        (saved ? "Saved. Refresh to reload. " : "") +
          (err instanceof Error ? err.message : "Please retry."),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <details
      className="mgg-gp"
      onToggle={(e) => {
        if (e.currentTarget.open && !data) void load();
      }}
    >
      <summary>
        Visitor approvals <span>Choose who receives each guest request</span>
      </summary>
      <fieldset disabled={busy}>
        <div className="gp-row">
          <label>
            Flat
            <select
              value={flat?.id ?? ""}
              onChange={(e) =>
                choose(data?.units.find((f) => String(f.id) === e.target.value))
              }
            >
              <option value="">Select a flat</option>
              {data?.units.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.block} · {f.floor} · {f.number}
                  {f.mode ? "" : " · Setup needed"}
                </option>
              ))}
            </select>
          </label>
          <label>
            Living arrangement
            <select
              disabled={!flat}
              value={mode}
              onChange={(e) => {
                setMode(e.target.value);
                setRules({});
                setMessage("");
              }}
            >
              <option value="">Choose arrangement</option>
              {Object.entries(modes).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
        </div>
        {flat && mode && (
          <>
            <p>
              Only select adults who currently live here and may view visitor
              photos and approve entry. Leave children and off-site owners off.
            </p>
            {flat.members.map((m) => {
              const options = data?.choices[mode]?.[m.member_type] ?? [];
              return (
                <div className="gp-row" key={m.id}>
                  <span>
                    {m.name} · #{m.id}
                    <small>
                      {m.member_type.replaceAll("_", " ")}{" "}
                      {m.ends_on && " · Ends " + m.ends_on}
                      {Number(m.must_change_password) === 1 &&
                        " · Login setup pending"}
                    </small>
                  </span>
                  <select
                    aria-label={"Approvals for " + m.name + " #" + m.id}
                    disabled={!options.length}
                    value={rules[m.id] ?? ""}
                    onChange={(e) => {
                      const copy = { ...rules };
                      if (e.target.value) copy[m.id] = e.target.value;
                      else delete copy[m.id];
                      setRules(copy);
                      setMessage("");
                    }}
                  >
                    <option value="">Off</option>
                    {options.map((o) => (
                      <option key={o} value={o}>
                        {groups[o]}
                      </option>
                    ))}
                  </select>
                </div>
              );
            })}
            <p>
              {mode === "vacant"
                ? "No visitors can be requested."
                : Object.keys(rules).length +
                  " selected. Each person needs an active resident login."}{" "}
              Saving updates occupancy. Moving to another group or changing the
              living arrangement starts a new visitor history.
            </p>
          </>
        )}
        <div className="gp-actions">
          <button type="button" onClick={() => void load()}>
            Refresh
          </button>
          <button
            type="button"
            disabled={!flat || !mode}
            onClick={() => void load(true)}
          >
            Save approvals
          </button>
        </div>
        <div role="status">{busy ? "Working…" : message}</div>
      </fieldset>
    </details>
  );
}
