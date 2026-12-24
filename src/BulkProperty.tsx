import { useRef, useState, type FormEvent } from "react";
import { Layers, ArrowRight, X } from "lucide-react";
import { request, ApiError } from "./auth/api";
import "./bulkProperty.css";
type Plan = {
  block: string;
  floors: number;
  flats: number;
  confirmation: string | null;
  conflicts: string[];
  rows: { label: string; units: string[] }[];
};
type Props = {
  blockId: number;
  floorId?: number;
  trail: string;
  done: (text: string) => void;
};
export default function BulkProperty({ blockId, floorId, trail, done }: Props) {
  const modal = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState("");
  const [plan, preview] = useState<Plan>();
  const [start, setStart] = useState("1"),
    [count, setCount] = useState(floorId ? "1" : "10"),
    [flats, setFlats] = useState("4"),
    [prefix, setPrefix] = useState("");
  const total = Number(count) * Number(flats);
  const payload: Record<string, string> = {
    block_id: String(blockId),
    start,
    count,
    flats,
    prefix,
  };
  if (floorId) payload.floor_id = String(floorId);
  async function run(write: boolean) {
    if (busy || (write && !plan?.confirmation)) return;
    setBusy(true);
    fail("");
    try {
      const res = await request(
        "/api/client/property/bulk",
        write
          ? { ...payload, action: "create", confirmation: plan!.confirmation! }
          : { ...payload, action: "preview" },
      );
      if (!res?.success || !res.data) throw Error();
      const data: Plan = res.data;
      if (write) {
        modal.current?.close();
        preview(undefined);
        done(
          (data.floors ? data.floors + " floors" : "") +
            (data.floors && data.flats ? " and " : "") +
            (data.flats ? data.flats + " flats" : "") +
            " added.",
        );
      } else {
        if (!Array.isArray(data.rows) || !Array.isArray(data.conflicts))
          throw Error();
        preview(data);
      }
    } catch (e) {
      const status = e instanceof ApiError ? e.status : 0;
      if (write) preview(undefined);
      fail(
        status === 409
          ? "This selection changed or conflicts with existing entries. Preview again."
          : status === 422
            ? "Check the numbers and prefix. Use up to 1,000 flats per batch."
            : status === 429
              ? "Wait a minute before trying again."
              : [401, 403, 419].includes(status)
                ? "Refresh and sign in again."
                : write
                  ? "Save could not be confirmed. Refresh the lists before retrying."
                  : "Preview unavailable. Check the API server and bulk route.",
      );
    } finally {
      setBusy(false);
    }
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    if (!plan) void run(false);
  }
  return (
    <>
      <button
        className="bp-launch"
        onClick={() => {
          fail("");
          preview(undefined);
          modal.current?.showModal();
        }}
      >
        <Layers />
        {floorId ? "Bulk add flats" : "Bulk add floors & flats"}
      </button>
      <dialog
        className="bp-modal"
        aria-label="Bulk setup"
        ref={modal}
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
      >
        <form onSubmit={submit}>
          <div className="pm-head">
            <strong>
              {plan
                ? "Review layout"
                : floorId
                  ? "Add flats to this floor"
                  : "Set up floors & flats"}
            </strong>
            <button
              type="button"
              aria-label="Close"
              disabled={busy}
              onClick={() => modal.current?.close()}
            >
              <X />
            </button>
          </div>
          <p>{trail}</p>
          {!plan ? (
            <>
              <fieldset disabled={busy}>
                <label>
                  {floorId ? "Floor number for flat IDs" : "Starting floor"}
                  <input
                    required
                    type="number"
                    min="0"
                    max="999"
                    value={start}
                    onChange={(e) => setStart(e.target.value)}
                  />
                </label>
                {!floorId && (
                  <label>
                    Total floors
                    <input
                      required
                      type="number"
                      min="1"
                      max="50"
                      value={count}
                      onChange={(e) => setCount(e.target.value)}
                    />
                  </label>
                )}
                <label>
                  {floorId ? "Number of flats" : "Flats per floor"}
                  <input
                    type="number"
                    required
                    min={floorId ? 1 : 0}
                    max="50"
                    value={flats}
                    onChange={(e) => setFlats(e.target.value)}
                  />
                </label>
                <label>
                  Prefix (optional)
                  <input
                    maxLength={10}
                    pattern="[A-Za-z0-9\-]*"
                    placeholder="A-"
                    value={prefix}
                    onChange={(e) => setPrefix(e.target.value)}
                  />
                </label>
              </fieldset>
              <p>
                Floor 0 uses G01, G02. Floor 1 uses 101, 102.{" "}
                {!floorId && "Enter 0 flats to create floors only."}
              </p>
              <div className="bp-total">
                {total > 1000
                  ? "Reduce to 1,000 flats or fewer."
                  : (floorId ? "" : count + " new floors · ") +
                    total +
                    " new flats"}
              </div>
            </>
          ) : (
            <>
              <div className="bp-total">
                {plan.block} · {plan.floors} new floors · {plan.flats} new flats
              </div>
              {plan.conflicts.length > 0 && (
                <p role="alert">
                  Already in use — {plan.conflicts.slice(0, 8).join(", ")}
                  {plan.conflicts.length > 8
                    ? " and " + (plan.conflicts.length - 8) + " more"
                    : ""}
                  . Change the range or use Bulk add flats on an existing floor.
                </p>
              )}
              <div className="bp-list">
                {plan.rows.map((row) => (
                  <div key={row.label}>
                    <b>{row.label}</b>
                    <span>{row.units.join(", ") || "Floor only"}</span>
                  </div>
                ))}
              </div>
            </>
          )}
          {error && <p role="alert">{error}</p>}
          <div className="bp-actions">
            {plan ? (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    preview(undefined);
                    fail("");
                  }}
                >
                  Edit
                </button>
                <button
                  className="primary"
                  type="button"
                  disabled={
                    busy || !plan.confirmation || !!plan.conflicts.length
                  }
                  onClick={() => void run(true)}
                >
                  {busy ? "Saving…" : "Confirm & create"}
                </button>
              </>
            ) : (
              <button
                type="submit"
                className="primary"
                disabled={busy || total > 1000}
              >
                {busy ? "Checking…" : "Preview layout"}
                <ArrowRight />
              </button>
            )}
          </div>
        </form>
      </dialog>
    </>
  );
}
