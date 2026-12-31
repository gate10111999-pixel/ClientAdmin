import { useEffect, useState, useRef } from "react";
import { request } from "./auth/api";
import { workbook } from "./visitorExcel";
import "./dailyStaff.css";
type Target = { key: string; label: string; state: string };
type Staff = {
  id: number;
  name: string;
  job: string;
  phone: string;
  rev: number;
  state: string;
  by: string;
  photo?: string;
  links: Target[];
  days: number[];
  start: string;
  end: string;
  log: number | null;
};
type Log = {
  id: number;
  name: string;
  flats: string;
  entry: string;
  exit: string;
  gate: number;
  outGate: number | null;
};
type Desk = {
  site: number;
  targets: Target[];
  items: Staff[];
  jobs: string[];
  month: string;
  logs: Log[];
  enabled: boolean;
  zone: string;
};
const path = "/api/client/desk/staff";
const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
async function portrait(file: File) {
  const img = await createImageBitmap(file);
  const scale = Math.min(1, 640 / Math.max(img.width, img.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(img.width * scale);
  canvas.height = Math.round(img.height * scale);
  canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
  img.close();
  return canvas.toDataURL("image/jpeg", 0.78).split(",")[1];
}
export default function DailyStaff() {
  const [desk, set] = useState<Desk>(),
    [busy, wait] = useState(false),
    [msg, say] = useState(""),
    [q, search] = useState(""),
    [tab, select] = useState("Directory"),
    [chosen, pick] = useState<number>(),
    [state, filter] = useState("");
  const lock = useRef(false);
  async function load(id?: number, month = desk?.month, form?: FormData) {
    if (lock.current) return;
    lock.current = true;
    wait(true);
    say("");
    let saved = false;
    try {
      if (form && desk) {
        const data: Record<string, string> = { site: String(desk.site) };
        for (const [k, v] of form) if (typeof v === "string") data[k] = v;
        const file = form.get("picture");
        if (file instanceof File && file.size)
          data.picture = await portrait(file);
        data.days = form.getAll("days").join(",");
        if (data.op === "verify" && !data.days)
          throw Error("Select at least one working day.");
        await request(path, data);
        saved = true;
        select("Directory");
        search("");
        filter("");
      }
      const r: Desk = (
        await request(
          path +
            "?" +
            (month ? "month=" + month + "&" : "") +
            (id ? "photo=" + id : ""),
        )
      ).data;
      set(r);
      pick(id);
      if (saved) say("Changes saved.");
    } catch (e) {
      say(
        saved
          ? "Saved. Refresh to load the latest records."
          : e instanceof Error
            ? e.message
            : "Please retry.",
      );
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  useEffect(() => {
    void load();
  }, []);
  const item = desk?.items.find((x) => x.id === chosen);
  const rows = [
    ["Staff ID", "Name", "Flat / resident", "In", "Out", "Gate in", "Gate out"],
    ...(desk?.logs || []).map((l) => [
      "DS-" + l.id,
      l.name,
      l.flats,
      l.entry,
      l.exit,
      String(l.gate),
      String(l.outGate ?? ""),
    ]),
  ];
  function download() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(workbook(rows));
    a.download = "Daily-staff-" + desk?.month + ".xlsx";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  const target = (
    <label>
      Flat and approving resident
      <select required name="target" defaultValue="">
        <option value="" disabled>
          Choose resident
        </option>
        {desk?.targets.map((t) => (
          <option key={t.key} value={t.key}>
            {t.label}
          </option>
        ))}
      </select>
    </label>
  );
  const match = desk?.items.filter(
    (x) =>
      (!state || x.state === state) &&
      [x.name, x.job, x.phone, "DS-" + x.id, ...x.links.map((l) => l.label)]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase()),
  );
  return (
    <section className="dsHome">
      <div className="dsRow">
        <div>
          <h1>Daily staff</h1>
          <p>Review identity, assign flats and track attendance.</p>
        </div>
        <button disabled={busy} onClick={() => load()}>
          Refresh
        </button>
      </div>
      {msg && <p role="status">{msg}</p>}
      {busy && <progress />}
      {desk && (
        <>
          {!desk.enabled && (
            <p role="status">
              Check-in is off. Turn on Daily staff in Guard setup to register
              and verify staff.
            </p>
          )}
          <fieldset disabled={busy}>
            <div className="dsRow">
              {["Directory", "Attendance", "Register staff"].map((x) => (
                <button
                  key={x}
                  aria-pressed={tab === x}
                  onClick={() => {
                    select(x);
                    pick(undefined);
                    say("");
                  }}
                >
                  {x}
                </button>
              ))}
            </div>
            {tab === "Attendance" ? (
              <>
                <div className="dsRow">
                  <input
                    type="month"
                    aria-label="Attendance month"
                    value={desk.month}
                    onChange={(e) => {
                      if (e.target.value) void load(undefined, e.target.value);
                    }}
                  />
                  <span>{desk.zone}</span>
                  <button disabled={rows.length < 2} onClick={download}>
                    Download Excel
                  </button>
                </div>
                <div style={{ overflowX: "auto" }}>
                  <table>
                    <thead>
                      <tr>
                        {rows[0].map((x) => (
                          <th key={x}>{x}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.slice(1).map((row, i) => (
                        <tr key={i}>
                          {row.map((v, j) => (
                            <td key={j}>{v}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {rows.length === 1 && <p>No attendance for this month.</p>}
              </>
            ) : tab === "Register staff" || item ? (
              <form
                key={item?.id ?? 0}
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  const b = (e.nativeEvent as SubmitEvent)
                    .submitter as HTMLButtonElement | null;
                  if (!b?.value) return;
                  f.set("op", b.value);
                  if (item) {
                    f.set("id", String(item.id));
                    f.set("rev", String(item.rev));
                  }
                  if (
                    !item ||
                    window.confirm(b.textContent + " · " + item.name + "?")
                  )
                    void load(undefined, desk.month, f);
                }}
              >
                {!item ? (
                  <>
                    <h2>New registration</h2>
                    <label>
                      Full name
                      <input required name="name" maxLength={70} />
                    </label>
                    <label>
                      Mobile number
                      <input
                        required
                        name="phone"
                        type="tel"
                        pattern="[1-9][0-9]{7,14}"
                      />
                    </label>
                    <label>
                      Work
                      <select name="job">
                        {desk.jobs.map((x) => (
                          <option key={x}>{x}</option>
                        ))}
                      </select>
                    </label>
                    {target}
                    <label>
                      Staff portrait
                      <input
                        type="file"
                        accept="image/*"
                        required
                        name="picture"
                      />
                    </label>
                    <button value="add">Register for verification</button>
                  </>
                ) : (
                  <>
                    <button type="button" onClick={() => pick(undefined)}>
                      ← Directory
                    </button>
                    <h2>
                      {item.name} · DS-{item.id}
                    </h2>
                    <p>
                      {item.job} · {item.phone} · Registered by {item.by}
                    </p>
                    {item.photo && (
                      <img
                        width="140"
                        alt="Staff portrait"
                        src={"data:image/jpeg;base64," + item.photo}
                      />
                    )}
                    <strong>
                      {item.state} {item.log ? " · Inside" : ""}
                    </strong>
                    {item.links.map((t) => (
                      <div className="dsRow" key={t.key}>
                        {t.label}
                        <b>{t.state}</b>
                      </div>
                    ))}
                    {item.state === "Pending" ? (
                      <>
                        <label>
                          {item.photo
                            ? "Replace portrait if needed"
                            : "Upload portrait before verification"}
                          <input
                            type="file"
                            name="picture"
                            accept="image/*"
                            required={!item.photo}
                          />
                        </label>
                        <h3>Working schedule · {desk.zone}</h3>
                        <div className="dsRow">
                          {weekdays.map((d, i) => (
                            <label key={d}>
                              <input
                                type="checkbox"
                                name="days"
                                value={i + 1}
                                defaultChecked
                              />
                              {d}
                            </label>
                          ))}
                        </div>
                        <div className="dsRow">
                          <label>
                            From
                            <input
                              type="time"
                              name="start"
                              required
                              defaultValue="06:00"
                            />
                          </label>
                          <label>
                            Until
                            <input
                              type="time"
                              name="end"
                              required
                              defaultValue="20:00"
                            />
                          </label>
                        </div>
                        <p>
                          Check the photo and mobile number before verifying.
                          Resident approval is still required.
                        </p>
                        <div className="dsRow">
                          <button value="verify">Verify identity</button>
                          <button value="reject" formNoValidate>
                            Reject registration
                          </button>
                        </div>
                      </>
                    ) : (
                      <>
                        <p>
                          {item.days.map((x) => weekdays[x - 1]).join(", ")} ·{" "}
                          {item.start} – {item.end}
                        </p>
                        {item.state === "Verified" && (
                          <>
                            <button value="disable" formNoValidate>
                              Deactivate
                            </button>
                            {target}
                            <button value="assign">
                              Request flat approval
                            </button>
                          </>
                        )}
                        {item.state === "Inactive" && (
                          <button value="activate">Reactivate</button>
                        )}
                      </>
                    )}
                  </>
                )}
              </form>
            ) : (
              <>
                <div className="dsRow">
                  <input
                    aria-label="Find staff"
                    placeholder="Name, phone, flat or ID"
                    value={q}
                    onChange={(e) => search(e.target.value)}
                  />
                  <select
                    aria-label="Status"
                    value={state}
                    onChange={(e) => filter(e.target.value)}
                  >
                    <option value="">All staff</option>
                    {["Pending", "Verified", "Inactive", "Rejected"].map(
                      (x) => (
                        <option key={x}>{x}</option>
                      ),
                    )}
                  </select>
                </div>
                <div className="dsCards">
                  {match?.map((x) => (
                    <button key={x.id} onClick={() => load(x.id)}>
                      <small>
                        DS-{x.id} · {x.job}
                      </small>
                      <strong>{x.name}</strong>
                      <span>
                        {x.state} {x.log ? " · Inside" : ""}
                      </span>
                      <small>
                        {x.links.filter((l) => l.state === "Approved").length}{" "}
                        of {x.links.length} approved · View details →
                      </small>
                    </button>
                  ))}
                </div>
                {!match?.length && (
                  <p>
                    No matching staff. Register a staff member or change the
                    filters.
                  </p>
                )}
              </>
            )}
          </fieldset>
        </>
      )}
    </section>
  );
}
