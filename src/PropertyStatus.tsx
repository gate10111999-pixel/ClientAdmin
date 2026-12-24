import { useRef, useState } from "react";
import { Power } from "lucide-react";
import { ApiError, request } from "./auth/api";
import "./propertyStatus.css";

type Props = {
  url: string;
  id: number;
  stamp: string;
  active: boolean;
  disabled: boolean;
  label: string;
  trail: string;
  level: number;
  done: (text: string) => void;
};
export default function PropertyStatus({
  url,
  id,
  stamp,
  active,
  disabled,
  label,
  trail,
  level,
  done,
}: Props) {
  const modal = useRef<HTMLDialogElement>(null);
  const [busy, wait] = useState(false);
  const [error, warn] = useState("");
  const action = active ? "Deactivate" : "Activate";
  const status = active ? "inactive" : "active";
  const hint = active
    ? [
        "Deactivate active floors and flats in this block first.",
        "Deactivate active flats on this floor first.",
        "Occupied flats and flats with pending or active members cannot be deactivated.",
      ][level]
    : "Only this record will be activated. Any inactive children will stay inactive.";
  async function submit() {
    if (busy) return;
    wait(true);
    warn("");
    try {
      const res = await request(url + "/" + id + "/status", { stamp, status });
      if (
        !res?.success ||
        res.data?.status !== status ||
        Number(res.data.id) !== id
      )
        throw Error();
      modal.current?.close();
      done(label + " is now " + status + ".");
    } catch (e) {
      const code = e instanceof ApiError ? e.status : 0;
      warn(
        code === 409
          ? active
            ? "Cannot deactivate. " + hint
            : "Check that the parent block and floor are active."
          : code === 412
            ? "This record has changed. Close and refresh the list."
            : [401, 403, 419].includes(code)
              ? "Refresh and sign in again."
              : code === 429
                ? "Wait a minute before retrying."
                : "Update not confirmed. Refresh the list before trying again.",
      );
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <button
        type="button"
        disabled={disabled || !stamp}
        className={"ps-switch " + (active ? "ps-off" : "ps-on")}
        title={action}
        aria-label={action + " " + label}
        onClick={() => {
          warn("");
          modal.current?.showModal();
        }}
      >
        <Power />
      </button>
      <dialog
        ref={modal}
        aria-label={action + " " + label}
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
      >
        <h2>
          {action} {label}?
        </h2>
        <p>{trail}</p>
        <p>
          {active ? "This keeps the record and its history. " : ""}
          {hint}
        </p>
        {error && <p role="alert">{error}</p>}
        <div className="ps-actions">
          <button disabled={busy} onClick={() => modal.current?.close()}>
            Cancel
          </button>
          <button
            disabled={busy || !!error}
            className={active ? "ps-danger" : "ps-confirm"}
            onClick={submit}
          >
            {busy ? "Saving…" : action}
          </button>
        </div>
      </dialog>
    </>
  );
}
