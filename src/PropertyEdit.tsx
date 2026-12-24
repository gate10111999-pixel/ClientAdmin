import { useState, useRef, type FormEvent } from "react";
import { Pencil, X } from "lucide-react";
import { ApiError, request } from "./auth/api";
import "./propertyEdit.css";

type RecordRow = {
  id: number;
  code?: string;
  name?: string;
  label?: string;
  sort_order?: number;
  unit_number?: string;
};
type Props = {
  path: string;
  row: RecordRow;
  trail: string;
  title: string;
  disabled: boolean;
  onDone: () => void;
};
export default function PropertyEdit({
  path,
  row,
  trail,
  title,
  disabled,
  onDone,
}: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [original, setOriginal] = useState<RecordRow>();
  const [busy, save] = useState(false);
  const [error, warn] = useState("");
  const label = row.name || row.label || "Flat " + row.unit_number;
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!original || busy) return;
    const data: Record<string, string> = {};
    new FormData(e.currentTarget).forEach((v, key) => {
      data[key] = String(v).trim();
      data["old_" + key] = String(original[key as keyof RecordRow] ?? "");
    });
    if (Object.values(data).some((v) => !v)) {
      warn("Complete all fields. Refresh if a value is missing.");
      return;
    }
    save(true);
    warn("");
    try {
      const res = await request(
        "/api/client/property/" + path + "/" + original.id + "/edit",
        data,
      );
      if (!res?.success || Number(res.data?.id) !== original.id) throw Error();
      dialog.current?.close();
      onDone();
    } catch (e) {
      const status = e instanceof ApiError ? e.status : 0;
      warn(
        status === 409
          ? "That code, floor name or flat number is already in use."
          : status === 412
            ? "This record changed. Close and refresh before editing again."
            : status === 422
              ? "Check the fields and display order."
              : status === 429
                ? "Wait a minute and try again."
                : [401, 403, 419].includes(status)
                  ? "Refresh and sign in again."
                  : "Could not confirm the update. Refresh the list before retrying.",
      );
    } finally {
      save(false);
    }
  }
  return (
    <>
      <button
        type="button"
        className="pe-icon"
        aria-label={"Edit " + label}
        title={"Edit " + label}
        disabled={disabled}
        onClick={() => {
          warn("");
          setOriginal({ ...row });
          dialog.current?.showModal();
        }}
      >
        <Pencil />
      </button>
      <dialog
        ref={dialog}
        aria-label={"Edit " + title}
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
        onClose={() => setOriginal(undefined)}
      >
        {original && (
          <form onSubmit={submit}>
            <div className="pm-head">
              <strong>Edit {title.toLowerCase()}</strong>
              <button
                type="button"
                aria-label="Close"
                disabled={busy}
                onClick={() => dialog.current?.close()}
              >
                <X />
              </button>
            </div>
            <p>{trail}</p>
            {path === "blocks" ? (
              <>
                <label>
                  Block code
                  <input
                    name="code"
                    maxLength={40}
                    required
                    defaultValue={original.code}
                  />
                </label>
                <label>
                  Block name
                  <input
                    name="name"
                    maxLength={120}
                    required
                    defaultValue={original.name}
                  />
                </label>
              </>
            ) : path === "floors" ? (
              <>
                <label>
                  Floor name
                  <input
                    name="label"
                    maxLength={40}
                    required
                    defaultValue={original.label}
                  />
                </label>
                <label>
                  Display order
                  <input
                    name="sort_order"
                    required
                    type="number"
                    min={-10000}
                    max={10000}
                    defaultValue={original.sort_order}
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
                  defaultValue={original.unit_number}
                />
              </label>
            )}
            <p>
              {path === "units"
                ? "Only the number changes. The floor and linked members stay the same."
                : "Existing flats keep their numbers."}
            </p>
            {error && <p role="alert">{error}</p>}
            <button className="primary" disabled={busy}>
              {busy ? "Saving…" : "Save changes"}
            </button>
          </form>
        )}
      </dialog>
    </>
  );
}
