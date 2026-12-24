import { useState, useEffect, type FormEvent } from "react";
import {
  ArrowLeft,
  UserRound,
  Files,
  Download,
  Trash2,
  Pencil,
  Building2,
} from "lucide-react";
import { request } from "./auth/api";
import "./residentDetails.css";
import "./guardProfile.css";
import { loginName } from "./GuardFields";
type Entry = {
  id: number;
  revision: number;
  kind: string;
  name?: string;
  relation?: string;
  category?: string;
  expiry?: string;
  status?: string;
  note?: string;
  created: string;
  mime?: string;
};
type Profile = {
  name: string;
  email?: string;
  mobile: string;
  employee_code: string;
  username: string;
  client: number;
  active: boolean;
  today: string;
  version: string;
  gateVersion: string;
  gender?: string;
  dob?: string;
  emergency?: string;
  joined?: string;
  agency?: string;
  employment?: string;
  address?: string;
  detail: string;
  gates: { id: string; label: string; active: boolean; assigned: boolean }[];
};
type Props = { record: number; initial: number; back: () => void };
const tabs = ["Overview", "Edit profile", "Documents", "Gates"];
async function fileRequest(path: string, form?: FormData) {
  const headers: Record<string, string> = {
    Accept: "application/json",
    "X-Requested-With": "XMLHttpRequest",
  };
  if (form) {
    const token = document.cookie
      .split("; ")
      .find((v) => v.startsWith("XSRF-TOKEN="));
    if (!token) throw Error("Session expired. Sign in again.");
    headers["X-XSRF-TOKEN"] = decodeURIComponent(token.slice(11));
  }
  const ctrl = new AbortController(),
    timer = setTimeout(() => ctrl.abort(), 45000);
  try {
    const res = await fetch(path, {
      headers,
      method: form ? "POST" : "GET",
      body: form,
      credentials: "same-origin",
      cache: "no-store",
      signal: ctrl.signal,
    });
    if (!res.ok) {
      const info = await res.json().catch(() => ({}));
      throw Error(
        res.status === 413
          ? "File too large. Maximum 2 MB."
          : res.status >= 500
            ? "Server error. Check the API and database migration."
            : info.message || "Request failed. Reload and try again.",
      );
    }
    if (form) {
      if ((await res.json()).data !== true)
        throw Error("Save not confirmed. Reload before retrying.");
      return;
    }
    const blob = await res.blob();
    if (!["image/png", "image/jpeg", "application/pdf"].includes(blob.type))
      throw Error("Unsupported file response.");
    return blob;
  } finally {
    clearTimeout(timer);
  }
}
function Photo({ url, initial }: { url: string; initial: string }) {
  const [src, set] = useState("");
  useEffect(() => {
    let stop = false,
      obj = "";
    if (url)
      void fileRequest(url)
        .then((b) => {
          if (!stop && b?.type.startsWith("image/")) {
            obj = URL.createObjectURL(b);
            set(obj);
          }
        })
        .catch(() => set(""));
    return () => {
      stop = true;
      if (obj) URL.revokeObjectURL(obj);
    };
  }, [url]);
  return (
    <div className="rd-avatar">
      {src ? <img alt="Guard" src={src} /> : initial}
    </div>
  );
}
export default function GuardProfile({ record, initial, back }: Props) {
  const path = "/api/client/desk/guards/" + record;
  const [tab, T] = useState(initial),
    [data, D] = useState<{ profile: Profile; rows: Entry[] }>(),
    [busy, B] = useState(false),
    [error, E] = useState(""),
    [notice, N] = useState(""),
    [review, R] = useState<Entry>(),
    [seq, S] = useState(0),
    [loading, L] = useState(true);
  useEffect(() => {
    let live = true;
    L(true);
    E("");
    Promise.all([request(path + "/profile"), request(path + "/details")])
      .then(([p, d]) => {
        if (!Array.isArray(p?.data?.gates) || !Array.isArray(d?.data))
          throw Error("Check the Guard Details API.");
        if (live) D({ profile: p.data, rows: d.data });
      })
      .catch((e) => {
        if (live) E(e.message);
      })
      .finally(() => {
        if (live) L(false);
      });
    return () => {
      live = false;
    };
  }, [path, seq]);
  const rows = data?.rows ?? [],
    docs = rows.filter((r) => r.kind === "document"),
    photo = rows.find((r) => r.kind === "photo");
  const url = (r: Entry) => path + "/details/" + r.id + "?v=" + r.revision;
  async function submit(
    op: string,
    item?: Entry,
    e?: FormEvent<HTMLFormElement>,
  ) {
    e?.preventDefault();
    if (busy || loading) return;
    if (
      op === "remove" &&
      !window.confirm(
        "Permanently remove " +
          (item?.name || item?.category || "this photo") +
          "?",
      )
    )
      return;
    const form = e ? new FormData(e.currentTarget) : new FormData();
    const file = form.get("file");
    if (file instanceof File && file.size > 2097152) {
      E("Choose a file up to 2 MB.");
      return;
    }
    form.set("op", op);
    if (item) {
      form.set("id", String(item.id));
      form.set("revision", String(item.revision));
    }
    B(true);
    E("");
    N("");
    try {
      await fileRequest(path + "/details", form);

      R(undefined);
      N(op === "remove" ? "Removed successfully." : "Changes saved.");
      S((s) => s + 1);
    } catch (err) {
      E((err as Error).message);
    } finally {
      B(false);
    }
  }
  async function download(r: Entry) {
    B(true);
    E("");
    try {
      const blob = await fileRequest(url(r));
      if (!blob) return;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "document-" + r.id + "." + blob.type.split("/")[1];
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    } catch (err) {
      E((err as Error).message);
    } finally {
      B(false);
    }
  }
  const p = data?.profile;
  async function change(op: string, e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!p || busy || loading) return;
    const f = new FormData(e.currentTarget);
    const body: Record<string, string> = {
      op,
      version: op === "profile" ? p.version : p.gateVersion,
    };
    if (op === "profile") f.forEach((v, k) => (body[k] = String(v).trim()));
    else {
      body.selection = f.getAll("gate").join(",");
      if (
        !body.selection &&
        p.gates.some((g) => g.assigned) &&
        !window.confirm("Remove all gate assignments for this guard?")
      )
        return;
    }
    B(true);
    E("");
    N("");
    try {
      const result = await request(path + "/profile", body);
      if (result?.data !== true)
        throw Error("Save not confirmed. Reload before retrying.");
      N(op === "profile" ? "Profile updated." : "Gate assignments updated.");
      T(0);
      S((s) => s + 1);
    } catch (err) {
      E((err as Error).message);
    } finally {
      B(false);
    }
  }
  const remove = (r: Entry) => (
    <button
      className="rd-del"
      aria-label={"Remove " + (r.name || r.category || r.kind)}
      onClick={() => submit("remove", r)}
    >
      <Trash2 />
    </button>
  );
  return (
    <section className="rd gp">
      <button disabled={busy} onClick={back}>
        <ArrowLeft /> Back to list
      </button>
      {error && (
        <p role="alert">
          {error}{" "}
          <button
            onClick={() => {
              R(undefined);
              S((s) => s + 1);
            }}
          >
            Reload
          </button>
        </p>
      )}
      {notice && !error && <p role="status">{notice}</p>}
      {loading && <p>Loading guard…</p>}
      {p && (
        <fieldset disabled={busy || loading}>
          <div className="rd-hero">
            <Photo
              key={photo ? url(photo) : "none"}
              url={photo ? url(photo) : ""}
              initial={p.name.slice(0, 1).toUpperCase()}
            />
            <div>
              <small>SECURITY · {p.employee_code || "#" + record}</small>
              <h1>{p.name}</h1>
              {loginName(p.client, p.username) || "Login not set"}
            </div>
            <em className={p.active ? "Active" : ""}>
              {p.active ? "Active" : "Disabled"}
            </em>
          </div>
          <div className="rd-nav">
            {tabs.map((t, i) => {
              const Icon = [UserRound, Pencil, Files, Building2][i];
              return (
                <button
                  key={t}
                  aria-pressed={tab === i}
                  onClick={() => {
                    T(i);
                    E("");
                    N("");

                    R(undefined);
                  }}
                >
                  <Icon />
                  {t}
                  {i === 3
                    ? " (" + p.gates.filter((x) => x.assigned).length + ")"
                    : i === 2
                      ? " (" + docs.length + ")"
                      : ""}
                </button>
              );
            })}
          </div>
          <div className="rd-body">
            {tab === 0 && (
              <>
                <article>
                  <h2>Contact details</h2>
                  <p>Mobile</p>
                  <strong>{p.mobile || "—"}</strong>
                  <p>Contact email</p>
                  <strong>{p.email || "—"}</strong>
                  <form key={seq} onSubmit={(e) => submit("photo", photo, e)}>
                    <label>
                      Profile photo · JPG or PNG, up to 2 MB
                      <input
                        type="file"
                        name="file"
                        accept="image/jpeg,image/png"
                        required
                      />
                    </label>
                    <button className="primary">
                      {photo ? "Replace photo" : "Upload photo"}
                    </button>
                  </form>
                  {photo && remove(photo)}
                </article>
                <article>
                  <h2>Employment</h2>
                  {[
                    ["Employee ID", p.employee_code],
                    ["Agency", p.agency],
                    ["Employment type", p.employment],
                    ["Joining date", p.joined],
                    ["Date of birth", p.dob],
                    ["Gender", p.gender],
                    ["Emergency phone", p.emergency],
                    ["Address", p.address],
                    ["Duty note", p.detail],
                    [
                      "Assigned gates",
                      p.gates
                        .filter((x) => x.assigned)
                        .map((x) => x.label + (x.active ? "" : " (inactive)"))
                        .join(", "),
                    ],
                  ].map(([title, value]) => (
                    <div className="gp-line" key={title}>
                      <span>{title}</span>
                      <b>{value || "—"}</b>
                    </div>
                  ))}
                </article>
              </>
            )}
            {tab === 1 && (
              <article className="gp-full">
                <form key={seq} onSubmit={(e) => change("profile", e)}>
                  <h2>Personal & contact details</h2>
                  <div className="gp-grid">
                    <label>
                      Full name
                      <input
                        name="name"
                        defaultValue={p.name}
                        required
                        maxLength={120}
                      />
                    </label>
                    <label>
                      Employee ID
                      <input
                        name="employee_code"
                        defaultValue={p.employee_code}
                        maxLength={32}
                        placeholder="SEC-001"
                      />
                    </label>
                    <label>
                      Mobile with country code
                      <input
                        type="tel"
                        name="mobile"
                        defaultValue={p.mobile}
                        placeholder="+91…"
                        pattern="[+][1-9][0-9]{7,14}"
                      />
                    </label>
                    <label>
                      Contact email
                      <input
                        type="email"
                        name="email"
                        defaultValue={p.email || ""}
                        maxLength={254}
                      />
                    </label>
                    <label>
                      Date of birth
                      <input
                        type="date"
                        name="dob"
                        max={p.today}
                        defaultValue={p.dob || ""}
                      />
                    </label>
                    <label>
                      Gender
                      <select name="gender" defaultValue={p.gender || ""}>
                        <option value="">Not specified</option>
                        <option>Male</option>
                        <option>Female</option>
                        <option>Other</option>
                      </select>
                    </label>
                    <label>
                      Emergency phone
                      <input
                        name="emergency"
                        type="tel"
                        pattern="[+][1-9][0-9]{7,14}"
                        defaultValue={p.emergency || ""}
                        placeholder="+91…"
                      />
                    </label>
                    <label>
                      Address
                      <textarea
                        name="address"
                        rows={2}
                        defaultValue={p.address || ""}
                        maxLength={500}
                      />
                    </label>
                  </div>
                  <h2>Employment</h2>
                  <div className="gp-grid">
                    <label>
                      Joining date
                      <input
                        type="date"
                        name="joined"
                        max={p.today}
                        defaultValue={p.joined || ""}
                      />
                    </label>
                    <label>
                      Employment type
                      <select
                        name="employment"
                        defaultValue={p.employment || ""}
                      >
                        <option value="">Not specified</option>
                        <option>Permanent</option>
                        <option>Contract</option>
                      </select>
                    </label>
                    <label>
                      Security agency
                      <input
                        name="agency"
                        maxLength={120}
                        defaultValue={p.agency || ""}
                      />
                    </label>
                    <label>
                      Duty note
                      <input
                        name="detail"
                        maxLength={300}
                        defaultValue={p.detail}
                      />
                    </label>
                  </div>
                  <p>
                    Contact changes keep the current app login. Use Gates to
                    change assignments.
                  </p>
                  <button className="primary">
                    {busy ? "Saving…" : "Save profile"}
                  </button>
                </form>
              </article>
            )}
            {tab === 3 && (
              <article className="gp-full">
                <h2>Gate assignments</h2>
                <p>
                  Assignments are shared with Gate Management. Uncheck a gate to
                  remove this guard.
                </p>
                {!p.active && <p>Enable this guard before adding gates.</p>}
                {!p.gates.length ? (
                  <p>Add a gate under Community → Gate management.</p>
                ) : (
                  <form key={seq} onSubmit={(e) => change("gates", e)}>
                    <div className="gp-grid">
                      {p.gates.map((x) => (
                        <label className="gp-gate" key={x.id}>
                          <input
                            type="checkbox"
                            name="gate"
                            value={x.id}
                            defaultChecked={x.assigned}
                            disabled={!x.assigned && (!x.active || !p.active)}
                          />
                          {x.label}
                          {!x.active ? " (inactive)" : ""}
                        </label>
                      ))}
                    </div>
                    <button className="primary">
                      {busy ? "Saving…" : "Save assignments"}
                    </button>
                  </form>
                )}
              </article>
            )}
            {tab === 2 && (
              <>
                <article>
                  {review ? (
                    <form
                      key={review.id}
                      onSubmit={(e) => submit("review", review, e)}
                    >
                      <h2>Review {review.category}</h2>
                      <label>
                        Verification status
                        <select name="status" defaultValue={review.status}>
                          <option>Pending</option>
                          <option>Verified</option>
                          <option>Rejected</option>
                        </select>
                      </label>
                      <label>
                        Note · required for rejection
                        <textarea
                          name="note"
                          maxLength={250}
                          defaultValue={review.note || ""}
                        />
                      </label>
                      <button className="primary">Save review</button>
                      <button type="button" onClick={() => R(undefined)}>
                        Cancel
                      </button>
                    </form>
                  ) : (
                    <form
                      key={seq}
                      onSubmit={(e) => submit("document", undefined, e)}
                    >
                      <h2>Upload document</h2>
                      <label>
                        Document type
                        <select name="category">
                          <option>ID proof</option>
                          <option>Police verification</option>
                          <option>Employment contract</option>
                          <option>Training certificate</option>
                          <option>Other</option>
                        </select>
                      </label>
                      <label>
                        Expiry date (optional)
                        <input type="date" name="expiry" />
                      </label>
                      <label>
                        PDF, JPG or PNG · up to 2 MB
                        <input
                          type="file"
                          name="file"
                          required
                          accept="image/jpeg,image/png,application/pdf"
                        />
                      </label>
                      <button className="primary">Upload document</button>
                    </form>
                  )}
                </article>
                <article>
                  <h2>Documents</h2>
                  {!docs.length && <p>No documents uploaded yet.</p>}
                  {docs.map((r) => (
                    <div key={r.id} className="rd-line">
                      <div>
                        <strong>{r.category}</strong>
                        <p>
                          Uploaded {r.created.slice(0, 10)}
                          {r.expiry ? " · Expires " + r.expiry : ""}
                        </p>
                        <em className={r.status}>{r.status}</em>
                        {r.note && <p>{r.note}</p>}
                      </div>
                      <button onClick={() => R(r)}>Review</button>
                      <button
                        aria-label={"Download " + r.category}
                        onClick={() => download(r)}
                      >
                        <Download />
                      </button>
                      {remove(r)}
                    </div>
                  ))}
                </article>
              </>
            )}
          </div>
        </fieldset>
      )}
    </section>
  );
}
