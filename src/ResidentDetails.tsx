import { useState, useEffect, type FormEvent } from "react";
import {
  ArrowLeft,
  UserRound,
  Users,
  Files,
  Download,
  Trash2,
  Pencil,
  Building2,
} from "lucide-react";
import { request } from "./auth/api";
import "./residentDetails.css";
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
  email: string;
  mobile: string;
  links: { id: number; type: string; label: string; start: string | null }[];
};
type Props = { record: number; status: string; back: () => void };
const tabs = ["Overview", "Family members", "Documents"];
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
      {src ? <img alt="Resident" src={src} /> : initial}
    </div>
  );
}
export default function ResidentDetails({ record, status, back }: Props) {
  const path = "/api/client/desk/residents/" + record;
  const [tab, T] = useState(0),
    [data, D] = useState<{ profile: Profile; rows: Entry[] }>(),
    [busy, B] = useState(false),
    [error, E] = useState(""),
    [notice, N] = useState(""),
    [editing, F] = useState<Entry>(),
    [review, R] = useState<Entry>(),
    [seq, S] = useState(0),
    [loading, L] = useState(true);
  useEffect(() => {
    let live = true;
    L(true);
    E("");
    Promise.all([request(path + "/profile"), request(path + "/details")])
      .then(([p, d]) => {
        if (!Array.isArray(p?.data?.links) || !Array.isArray(d?.data))
          throw Error("Check the Resident Details API.");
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
    family = rows.filter((r) => r.kind === "family"),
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
      F(undefined);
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
    <section className="rd">
      <button disabled={busy} onClick={back}>
        <ArrowLeft /> Back to list
      </button>
      {error && (
        <p role="alert">
          {error}{" "}
          <button
            onClick={() => {
              F(undefined);
              R(undefined);
              S((s) => s + 1);
            }}
          >
            Reload
          </button>
        </p>
      )}
      {notice && !error && <p role="status">{notice}</p>}
      {loading && <p>Loading resident…</p>}
      {p && (
        <fieldset disabled={busy || loading}>
          <div className="rd-hero">
            <Photo
              key={photo ? url(photo) : "none"}
              url={photo ? url(photo) : ""}
              initial={p.name.slice(0, 1).toUpperCase()}
            />
            <div>
              <small>RESIDENT · #{record}</small>
              <h1>{p.name}</h1>
              {p.email}
            </div>
            <em className={status}>{status}</em>
          </div>
          <div className="rd-nav">
            {tabs.map((t, i) => {
              const Icon = [UserRound, Users, Files][i];
              return (
                <button
                  key={t}
                  aria-pressed={tab === i}
                  onClick={() => {
                    T(i);
                    E("");
                    N("");
                    F(undefined);
                    R(undefined);
                  }}
                >
                  <Icon />
                  {t}
                  {i === 1
                    ? " (" + family.length + ")"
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
                  <strong>{p.mobile}</strong>
                  <p>Sign-in email</p>
                  <strong>{p.email}</strong>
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
                  <h2>Active flats</h2>
                  {!p.links.length && (
                    <p>Use Flats in the directory to link a flat.</p>
                  )}
                  {p.links.map((l) => (
                    <div className="rd-line" key={l.id}>
                      <Building2 />
                      <div>
                        <strong>{l.label}</strong>
                        <p>
                          {l.type.replaceAll("_", " ")} ·{" "}
                          {l.start || "Start date unknown"}
                        </p>
                      </div>
                    </div>
                  ))}
                </article>
              </>
            )}
            {tab === 1 && (
              <>
                <article>
                  <h2>
                    {editing ? "Edit family member" : "Add family member"}
                  </h2>
                  <p>
                    Family records do not create accounts or grant gate access.
                  </p>
                  <form
                    key={String(editing?.id) + "-" + seq}
                    onSubmit={(e) => submit("family", editing, e)}
                  >
                    <label>
                      Full name
                      <input
                        name="name"
                        required
                        maxLength={100}
                        defaultValue={editing?.name}
                      />
                    </label>
                    <label>
                      Relationship
                      <input
                        name="relation"
                        required
                        maxLength={48}
                        defaultValue={editing?.relation}
                        placeholder="e.g. Parent, spouse or child"
                      />
                    </label>
                    <button className="primary">
                      {editing ? "Save changes" : "Add member"}
                    </button>
                    {editing && (
                      <button type="button" onClick={() => F(undefined)}>
                        Cancel
                      </button>
                    )}
                  </form>
                </article>
                <article>
                  <h2>Family members</h2>
                  {!family.length && <p>No family members added yet.</p>}
                  {family.map((r) => (
                    <div key={r.id} className="rd-line">
                      <div>
                        <strong>{r.name}</strong>
                        <p>{r.relation}</p>
                      </div>
                      <button
                        aria-label={"Edit " + r.name}
                        onClick={() => F(r)}
                      >
                        <Pencil />
                      </button>
                      {remove(r)}
                    </div>
                  ))}
                </article>
              </>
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
                          <option>Rental agreement</option>
                          <option>Ownership proof</option>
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
