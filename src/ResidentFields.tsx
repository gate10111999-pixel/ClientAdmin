import { Building2 as FlatIcon } from "lucide-react";
import { useEffect, useState, useRef, type FormEvent } from "react";
import { request } from "./auth/api";
import "./residentFields.css";

type Option = {
  id: number;
  name?: string;
  label?: string;
  unit_number?: string;
  code?: string;
};
function Pick({
  title,
  path,
  parent,
  value,
  choose,
}: {
  title: string;
  path: string;
  parent: string;
  value: string;
  choose: (s: string) => void;
}) {
  const [list, set] = useState<Option[]>([]),
    [pending, load] = useState(true),
    [error, fail] = useState(""),
    [retry, again] = useState(0);
  useEffect(() => {
    let stop = false;
    load(true);
    fail("");
    set([]);
    async function read() {
      try {
        const options: Option[] = [];
        for (let page = 1; !stop; page++) {
          const res = await request(
            "/api/client/property/" +
              path +
              "/browse?status=active&page=" +
              page +
              parent,
          );
          if (stop) return;
          if (!Array.isArray(res?.data?.items))
            throw Error("Property list unavailable.");
          options.push(...res.data.items);
          if (!res.data.has_more) break;
        }
        if (!stop) set(options);
      } catch (e) {
        if (!stop) fail((e as Error).message);
      } finally {
        if (!stop) load(false);
      }
    }
    void read();
    return () => {
      stop = true;
    };
  }, [path, parent, retry]);
  return (
    <div>
      <label>
        {title}
        <select
          name={
            title.toLowerCase() === "flat"
              ? "unit_id"
              : title.toLowerCase() + "_id"
          }
          required
          value={value}
          onChange={(e) => choose(e.target.value)}
        >
          <option value="">
            {pending
              ? "Loading…"
              : error
                ? "Unavailable"
                : list.length
                  ? "Select " + title.toLowerCase()
                  : "No active " + title.toLowerCase() + "s"}
          </option>
          {list.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name ? r.name + " · " + r.code : (r.label ?? r.unit_number)}
            </option>
          ))}
        </select>
      </label>
      {error && (
        <div role="alert">
          {error}{" "}
          <button type="button" onClick={() => again(retry + 1)}>
            Retry
          </button>
        </div>
      )}
    </div>
  );
}
export function ResidentFields() {
  const [block, B] = useState(""),
    [floor, F] = useState(""),
    [unit, U] = useState("");
  const today = new Date();
  const date = new Date(today.getTime() - today.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
  return (
    <fieldset className="rf">
      <legend>Flat assignment</legend>
      <Pick
        title="Block"
        path="blocks"
        parent=""
        value={block}
        choose={(s) => {
          B(s);
          F("");
          U("");
        }}
      />
      <div className="rf-pair">
        {block && (
          <Pick
            key={"b" + block}
            title="Floor"
            path="floors"
            parent={"&block_id=" + block}
            value={floor}
            choose={(s) => {
              F(s);
              U("");
            }}
          />
        )}
        {floor && (
          <Pick
            key={"f" + floor}
            title="Flat"
            path="units"
            parent={"&floor_id=" + floor}
            value={unit}
            choose={U}
          />
        )}
      </div>
      <label>
        Resident type
        <select name="member_type" required defaultValue="">
          <option value="">Select type</option>
          <option value="OWNER">Owner</option>
          <option value="TENANT">Tenant</option>
          <option value="OWNER_FAMILY">Owner family</option>
          <option value="TENANT_FAMILY">Tenant family</option>
        </select>
      </label>
      <label>
        Membership start date
        <input
          name="starts_on"
          type="date"
          required
          max={date}
          defaultValue={date}
        />
      </label>
      <small>
        Saving approves this membership immediately. Flat occupancy is managed
        separately.
      </small>
    </fieldset>
  );
}
type Link = {
  id: number;
  label: string;
  status: string;
  start: string | null;
  end: string | null;
};
export function FlatHistory({
  record,
  name,
  refresh,
}: {
  record: number;
  name: string;
  refresh: () => Promise<void>;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const [rows, set] = useState<Link[]>([]),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [adding, add] = useState(false),
    [ready, loaded] = useState(false);
  async function run(body?: Record<string, string>) {
    if (busy) return;
    wait(true);
    fail("");
    try {
      const result = await request(
        "/api/client/desk/residents/" + record + "/flats",
        body,
      );
      if (!Array.isArray(result?.data)) throw Error("Check the resident API.");
      set(result.data);
      loaded(true);
      if (body) {
        modal.current?.close();
        await refresh();
      }
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data: Record<string, string> = { op: "link" };
    new FormData(e.currentTarget).forEach((v, k) => (data[k] = String(v)));
    void run(data);
  }
  return (
    <>
      <button title="Flats and history" aria-label={"Flats for "+name}
        onClick={() => {
          add(false);
          set([]);
          loaded(false);
          modal.current?.showModal();
          void run();
        }}
      >
        <FlatIcon/>
      </button>
      <dialog
        ref={modal}
        className="rf-modal"
        aria-label={"Flats for " + name}
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
      >
        <div className="sectiontitle">
          <h2>{name}</h2>
          <button disabled={busy} onClick={() => modal.current?.close()}>
            Close
          </button>
        </div>
        {ready && !adding && (
          <>
            <p>Flat history</p>
            {!rows.length && (
              <p>
                No linked flats. Previous text entries are not verified
                assignments.
              </p>
            )}
            {rows.map((r) => (
              <div key={r.id} className="rf-entry">
                <strong>{r.label}</strong>
                <p>
                  {r.status} · {r.start ?? "Unknown start"}
                  {r.end ? " – " + r.end : ""}
                </p>
                {r.status === "active" && (
                  <button
                    disabled={busy}
                    onClick={() => {
                      if (
                        window.confirm(
                          "End membership today for " +
                            r.label +
                            "? If this is the last active flat, the resident account will also be disabled.",
                        )
                      )
                        void run({ op: "end", link_id: String(r.id) });
                    }}
                  >
                    End membership
                  </button>
                )}
              </div>
            ))}
            <button
              disabled={busy}
              onClick={() => {
                fail("");
                add(true);
              }}
            >
              + Link flat
            </button>
          </>
        )}
        {adding && (
          <form onSubmit={submit}>
            <ResidentFields />
            <p>Linking a flat keeps the current account status.</p>
            <button className="primary" disabled={busy}>
              Save assignment
            </button>
          </form>
        )}
        {busy && <p role="status">Please wait…</p>}
        {error && <p role="alert">{error}</p>}
      </dialog>
    </>
  );
}
