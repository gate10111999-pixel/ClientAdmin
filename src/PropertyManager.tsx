import PropertyStatus from "./PropertyStatus";
import PropertyEdit from "./PropertyEdit";
import BulkProperty from "./BulkProperty";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  Building2,
  Layers,
  DoorOpen,
  ChevronRight,
  Plus,
  X,
  RefreshCw,
  Check,
} from "lucide-react";
import { request, ApiError } from "./auth/api";
import "./property.css";

type Row = {
  stamp: string;
  block_id?: number;
  id: number;
  is_active: number | boolean;
  name?: string;
  code?: string;
  label?: string;
  sort_order?: number;
  unit_number?: string;
  occupancy?: string;
};
const levels = [
  { path: "blocks", title: "Block", icon: Building2, parent: "" },
  { path: "floors", title: "Floor", icon: Layers, parent: "block_id" },
  { path: "units", title: "Flat", icon: DoorOpen, parent: "floor_id" },
];
function message(e: unknown) {
  if (e instanceof ApiError) {
    if ([401, 419].includes(e.status)) return "Session expired. Sign in again.";
    if (e.status === 409)
      return "This entry conflicts with an existing record. Refresh and check the list.";
    if (e.status === 422)
      return "Check your details and make sure the selected block or floor is active.";
  }
  return e instanceof Error ? e.message : "Unable to connect. Try again.";
}
function Panel({
  level,
  parent,
  trail,
}: {
  level: number;
  parent?: Row;
  trail: string;
}) {
  const { path, title, icon: Icon, parent: field } = levels[level];
  const url = "/api/client/property/" + path;
  const enabled = level === 0 || !!parent;
  const [rows, setRows] = useState<Row[]>([]);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [choice, choose] = useState<number>();
  const [page, toPage] = useState(1);
  const [more, setMore] = useState(false);
  const [revision, reload] = useState(0);
  const [loading, load] = useState(enabled);
  const [error, fail] = useState("");
  const [saving, save] = useState(false);
  const [problem, warn] = useState("");
  const [notice, notify] = useState("");
  const modal = useRef<HTMLDialogElement>(null);
  const selected =
    rows.find((r) => r.id === choice && Number(r.is_active) === 1) ??
    rows.find((r) => Number(r.is_active) === 1);
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    load(true);
    fail("");
    const query = new URLSearchParams({
      page: String(page),
      status: filter,
      q: search.trim(),
    });
    if (parent) query.set(field, String(parent.id));
    const timer = window.setTimeout(
      () => {
        request(url + "/browse?" + query)
          .then((res) => {
            if (!live) return;
            if (
              !Array.isArray(res?.data?.items) ||
              res.data.items.some((r: Row) => !r.stamp)
            )
              throw Error("Unexpected property response.");
            if (!res.data.items.length && page > 1) {
              toPage(page - 1);
              return;
            }
            setRows(res.data.items);
            setMore(!!res.data.has_more);
          })
          .catch((e) => {
            if (live) {
              fail(message(e));
              setRows([]);
              setMore(false);
            }
          })
          .finally(() => {
            if (live) load(false);
          });
      },
      search ? 300 : 0,
    );
    return () => {
      window.clearTimeout(timer);
      live = false;
    };
  }, [url, page, revision, enabled, field, parent?.id, search, filter]);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (saving) return;
    const form = e.currentTarget,
      body: Record<string, string> = {};
    new FormData(form).forEach((v, k) => {
      body[k] = String(v).trim();
    });
    if (Object.values(body).some((v) => !v)) {
      warn("Fill in every field.");
      return;
    }
    if (parent) body[field] = String(parent.id);
    save(true);
    warn("");
    try {
      const result = await request(url, body);
      if (!result?.success || !result.data?.id)
        throw Error("Refresh the list to check whether the entry was saved.");
      modal.current?.close();
      notify(
        title + " " + (body.code || body.label || body.unit_number) + " added.",
      );
      choose(Number(result.data.id));
      reload((n) => n + 1);
    } catch (e) {
      warn(message(e));
    } finally {
      save(false);
    }
  }
  return (
    <>
      <div className="pm-box">
        <div className="pm-head">
          <Icon />
          <strong>{title}s</strong>
          {enabled && (
            <button
              aria-label={"Refresh " + title + "s"}
              disabled={loading}
              onClick={() => {
                notify("");
                reload((n) => n + 1);
              }}
            >
              <RefreshCw />
            </button>
          )}
        </div>
        <div className="pm-path">
          {enabled
            ? trail
            : "Select a " + levels[level - 1].title.toLowerCase() + " first"}
        </div>
        {parent && !loading && !error && (
          <BulkProperty
            blockId={level === 1 ? parent.id : Number(parent.block_id)}
            floorId={level === 2 ? parent.id : undefined}
            trail={trail}
            done={(text) => {
              notify(text);
              reload((n) => n + 1);
            }}
          />
        )}
        {enabled && (
          <button
            className="pm-add"
            disabled={loading || !!error}
            onClick={() => {
              warn("");
              notify("");
              modal.current?.querySelector("form")?.reset();
              modal.current?.showModal();
            }}
          >
            <Plus /> Add {title.toLowerCase()}
          </button>
        )}
        {enabled && (
          <div className="ps-tools">
            <input
              type="search"
              maxLength={120}
              placeholder={["Name or code", "Floor name", "Flat number"][level]}
              aria-label={"Search " + title + "s"}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                toPage(1);
                notify("");
              }}
            />
            <select
              aria-label={title + " status"}
              value={filter}
              onChange={(e) => {
                setFilter(e.target.value);
                toPage(1);
                notify("");
              }}
            >
              <option value="all">All</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
            {(search || filter !== "all") && (
              <button
                onClick={() => {
                  setSearch("");
                  setFilter("all");
                  toPage(1);
                  notify("");
                }}
              >
                Reset
              </button>
            )}
          </div>
        )}
        {notice && (
          <p role="status">
            <Check /> {notice}
          </p>
        )}
        {error && <p role="alert">{error}</p>}
        {loading && <p role="status">Loading…</p>}
        {!loading && enabled && !error && !rows.length && (
          <p>
            {search || filter !== "all"
              ? "No matches. Reset the filters to see all entries."
              : "No " + title.toLowerCase() + "s yet."}
          </p>
        )}
        <div className="pm-list" hidden={loading}>
          {rows.map((r) => {
            const label = r.name || r.label || "Flat " + r.unit_number;
            const active = Number(r.is_active) === 1;
            const detail = !active
              ? "Inactive"
              : r.code || r.occupancy?.replaceAll("_", " ");
            return (
              <div
                key={r.id}
                className={"pe-line ps-line " + (active ? "" : "ps-inactive")}
              >
                {level === 2 ? (
                  <div className="pm-row" key={r.id}>
                    <DoorOpen />
                    {label}
                    <small>{detail}</small>
                  </div>
                ) : (
                  <button
                    type="button"
                    key={r.id}
                    disabled={!active || loading}
                    className="pm-row"
                    aria-pressed={selected?.id === r.id}
                    onClick={() => {
                      choose(r.id);
                      notify("");
                    }}
                  >
                    {label}
                    <small>{detail}</small>
                    <ChevronRight />
                  </button>
                )}
                <PropertyEdit
                  path={path}
                  row={r}
                  trail={trail}
                  title={title}
                  disabled={!active || loading}
                  onDone={() => {
                    notify(title + " updated.");
                    reload((n) => n + 1);
                  }}
                />
                <PropertyStatus
                  url={url}
                  id={r.id}
                  active={active}
                  stamp={r.stamp}
                  level={level}
                  label={label}
                  trail={trail}
                  disabled={loading}
                  done={(text) => {
                    notify(text);
                    load(true);
                    reload((n) => n + 1);
                  }}
                />{" "}
              </div>
            );
          })}
        </div>
        {(page > 1 || more) && (
          <div className="pm-pages">
            <button
              disabled={page === 1 || loading}
              onClick={() => toPage(page - 1)}
            >
              Previous
            </button>
            {page}
            <button
              disabled={!more || loading}
              onClick={() => toPage(page + 1)}
            >
              Next
            </button>
          </div>
        )}
        <dialog
          ref={modal}
          aria-label={"Add " + title}
          onCancel={(e) => {
            if (saving) e.preventDefault();
          }}
        >
          <form onSubmit={submit}>
            <div className="pm-head">
              <strong>Add {title.toLowerCase()}</strong>
              <button
                type="button"
                aria-label="Close"
                disabled={saving}
                onClick={() => modal.current?.close()}
              >
                <X />
              </button>
            </div>
            <p>{trail}</p>
            {level === 0 ? (
              <>
                <label>
                  Block code
                  <input required name="code" maxLength={40} placeholder="A" />
                </label>
                <label>
                  Block name
                  <input
                    required
                    name="name"
                    maxLength={120}
                    placeholder="Block A"
                  />
                </label>
              </>
            ) : level === 1 ? (
              <>
                <label>
                  Floor name
                  <input
                    required
                    name="label"
                    maxLength={40}
                    placeholder="First floor"
                  />
                </label>
                <label>
                  Display order
                  <input
                    type="number"
                    name="sort_order"
                    defaultValue="0"
                    required
                    min={-10000}
                    max={10000}
                  />
                </label>
              </>
            ) : (
              <label>
                Flat number
                <input
                  name="unit_number"
                  required
                  maxLength={40}
                  placeholder="101"
                />
              </label>
            )}
            {problem && <p role="alert">{problem}</p>}
            <button className="primary" disabled={saving}>
              {saving ? "Saving…" : "Save " + title.toLowerCase()}
            </button>
          </form>
        </dialog>
      </div>
      {level < 2 && (
        <Panel
          level={level + 1}
          key={loading ? "loading" : (selected?.id ?? "empty")}
          parent={loading ? undefined : selected}
          trail={
            level === 0 ? selected?.name || "" : trail + " / " + selected?.label
          }
        />
      )}
    </>
  );
}
export default function PropertyManager({ site }: { site: string }) {
  return (
    <div className="pm">
      <div className="pm-note">
        Select a block to see its floors, then select a floor to manage flats.
      </div>
      <div className="pm-grid">
        <Panel level={0} trail={site} />
      </div>
    </div>
  );
}
