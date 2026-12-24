import { useRef, useState, type FormEvent } from "react";
import { Pencil, X, UserRound, Building2 } from "lucide-react";
import { request } from "./auth/api";
import "./residentEdit.css";

type Profile = {
  name: string;
  email: string;
  mobile: string;
  version: string;
  today: string;
  links: { id: number; label: string; type: string; start: string | null }[];
};
export default function ResidentEdit({
  record,
  name,
  refresh,
}: {
  record: number;
  name: string;
  refresh: () => Promise<void>;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const [profile, set] = useState<Profile>(),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [index, select] = useState(0);
  const link = profile?.links[index];
  const path = "/api/client/desk/residents/" + record + "/profile";
  async function open() {
    if (busy) return;
    wait(true);
    fail("");
    set(undefined);
    select(0);
    modal.current?.showModal();
    try {
      const r = await request(path);
      if (!Array.isArray(r?.data?.links) || !r.data.version)
        throw Error("Check the profile API.");
      set(r.data);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!profile || busy) return;
    const data: Record<string, string> = { version: profile.version };
    new FormData(e.currentTarget).forEach(
      (v, k) => (data[k] = String(v).trim()),
    );
    if (data.email.toLowerCase() !== profile.email) {
      if (
        !window.confirm(
          "Change the sign-in email to " +
            data.email +
            "? The resident will need the new email to sign in.",
        )
      )
        return;
      data.confirm_email = "yes";
    }
    wait(true);
    fail("");
    try {
      const result = await request(path, data);
      if (result?.data !== true)
        throw Error("Save not confirmed. Refresh before retrying.");
      modal.current?.close();
      await refresh();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <button
        className="re-edit"
        title="Edit resident"
        aria-label={"Edit " + name}
        onClick={open}
        disabled={busy}
      >
        <Pencil />
      </button>
      <dialog
        className="re-panel"
        ref={modal}
        aria-label="Edit resident"
        onClose={() => set(undefined)}
        onCancel={(e) => {
          if (busy) e.preventDefault();
        }}
      >
        <form onSubmit={save}>
          <div className="sectiontitle">
            <h2>Edit resident</h2>
            <button
              type="button"
              aria-label="Close"
              disabled={busy}
              onClick={() => modal.current?.close()}
            >
              <X />
            </button>
          </div>
          {profile && (
            <>
              <h3>
                <UserRound />
                Profile &amp; contact
              </h3>
              <div className="re-grid">
                <label className="re-wide">
                  Full name
                  <input
                    name="name"
                    defaultValue={profile.name}
                    required
                    maxLength={120}
                  />
                </label>
                <label>
                  Sign-in email
                  <input
                    type="email"
                    name="email"
                    defaultValue={profile.email}
                    maxLength={254}
                    required
                  />
                </label>
                <label>
                  Mobile with country code
                  <input
                    name="mobile"
                    type="tel"
                    defaultValue={profile.mobile}
                    pattern="[+][1-9][0-9]{7,14}"
                    required
                  />
                </label>
              </div>
              <p>
                Contact changes may require signing in again. The password stays
                the same.
              </p>
              <h3>
                <Building2 />
                Flat membership
              </h3>
              {link ? (
                <div className="re-grid">
                  <label className="re-wide">
                    Active flat
                    <select
                      value={index}
                      onChange={(e) => select(Number(e.target.value))}
                    >
                      {profile.links.map((l, i) => (
                        <option key={l.id} value={i}>
                          {l.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <input type="hidden" name="link_id" value={link.id} />
                  <label>
                    Resident type
                    <select
                      key={"t" + link.id}
                      name="member_type"
                      defaultValue={link.type}
                    >
                      <option value="OWNER">Owner</option>
                      <option value="TENANT">Tenant</option>
                      <option value="OWNER_FAMILY">Owner family</option>
                      <option value="TENANT_FAMILY">Tenant family</option>
                    </select>
                  </label>
                  <label>
                    Start date
                    <input
                      key={"d" + link.id}
                      defaultValue={link.start ?? ""}
                      required={!!link.start}
                      type="date"
                      name="starts_on"
                      max={profile.today}
                    />
                  </label>
                </div>
              ) : (
                <p>No active flat. Use Flats to link one.</p>
              )}
              {link && (
                <p>
                  Save corrections for one flat at a time. Use Flats for
                  transfers or move-outs.
                </p>
              )}
            </>
          )}
          {error && <p role="alert">{error}</p>}
          {busy && !profile && <p role="status">Loading resident…</p>}
          <div className="re-foot">
            <button
              type="button"
              disabled={busy}
              onClick={() => modal.current?.close()}
            >
              Cancel
            </button>
            {profile && (
              <button className="primary" disabled={busy}>
                {busy ? "Saving…" : "Save changes"}
              </button>
            )}
          </div>
        </form>
      </dialog>
    </>
  );
}
