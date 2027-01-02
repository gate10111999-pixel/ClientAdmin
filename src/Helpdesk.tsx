import { useState, useRef, useEffect } from "react";
import { request } from "./auth/api";
import "./helpdesk.css";
type Member = {
  id: number;
  department: string;
  technician: string;
  active: number;
};
type Ticket = {
  id: number;
  state: string;
  revision: number;
  priority: string;
  category: string;
  place: string;
  description: string;
  from: string;
  preferred: string;
  assignee: string;
  team: number;
  updated: string;
  created: string;
  due: string | null;
  overdue: boolean;
  rating: number | null;
  attached: boolean;
  image?: string;
  history?: { role: string; action: string; note: string; at: string }[];
};
type Data = {
  site: number;
  zone: string;
  team: Member[];
  items: Ticket[];
  more: boolean;
};
const endpoint = "/api/client/desk/helpdesk";
const states = [
  "Open",
  "Assigned",
  "In progress",
  "Resolved",
  "Closed",
  "Reopened",
];
const live = (x: Ticket) => !["Resolved", "Closed"].includes(x.state);
function report(items: Ticket[], zone: string) {
  const rows = [
    [
      "Ticket",
      "Category",
      "Location",
      "Reported by",
      "Description",
      "Status",
      "Priority",
      "Assigned to",
      "Preferred time",
      "Created (" + zone + ")",
      "Last update",
      "Due",
      "Overdue",
      "Rating",
    ],
    ...items.map((x) => [
      x.id,
      x.category,
      x.place,
      x.from,
      x.description,
      x.state,
      x.priority,
      x.assignee,
      x.preferred,
      x.created,
      x.updated,
      x.due,
      x.overdue ? "Yes" : "No",
      x.rating,
    ]),
  ];
  const text = (v: unknown) =>
    String(v ?? "")
      .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;");
  const xml =
    '<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="Helpdesk"><Table><Column ss:Width="120" ss:Span="13"/>' +
    rows
      .map(
        (row) =>
          "<Row>" +
          row
            .map(
              (v) =>
                '<Cell><Data ss:Type="String">' + text(v) + "</Data></Cell>",
            )
            .join("") +
          "</Row>",
      )
      .join("") +
    "</Table></Worksheet></Workbook>";
  const a = document.createElement("a");
  a.download = "Helpdesk.xml";
  a.href = URL.createObjectURL(
    new Blob([xml], { type: "application/vnd.ms-excel" }),
  );
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
export default function Helpdesk() {
  const [data, set] = useState<Data>(),
    [focus, show] = useState<Ticket>(),
    [team, manage] = useState(false),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [q, search] = useState(""),
    [filter, select] = useState("Active"),
    [note, write] = useState(""),
    [dept, department] = useState(""),
    [name, tech] = useState("");
  const lock = useRef(false);
  async function run(op = "list", fields: Record<string, string> = {}) {
    if (lock.current) return;
    lock.current = true;
    wait(true);
    fail("");
    try {
      const d = (
        await request(
          endpoint,
          op === "list"
            ? undefined
            : { site: String(data?.site), op, ...fields },
        )
      ).data as Data;
      if (["list", "team", "toggle"].includes(op)) {
        const map = new Map(d.items.map((x) => [x.id, x]));
        let more = d.more,
          page = 1;
        while (more) {
          const next = (await request(endpoint + "?page=" + ++page))
            .data as Data;
          if (next.site !== d.site)
            throw Error("Community changed. Reload the page.");
          next.items.forEach((x) => {
            if (!map.has(x.id)) map.set(x.id, x);
          });
          more = next.more;
        }
        set({ ...d, items: Array.from(map.values()) });
        show(undefined);
        if (op === "team") {
          department("");
          tech("");
        }
      } else {
        const ticket = d.items[0];
        if (!ticket) throw Error("Ticket unavailable. Refresh the list.");
        show(ticket);
        set((old) => ({
          ...d,
          items: [
            ticket,
            ...(old?.items ?? []).filter((x) => x.id !== ticket.id),
          ],
        }));
      }
      write("");
    } catch (e) {
      fail(
        e instanceof Error
          ? e.message
          : "Could not confirm update. Refresh and retry.",
      );
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  useEffect(() => {
    void run();
  }, []);
  const rows = data?.items ?? [],
    members = data?.team ?? [];
  const list = rows.filter(
    (x) =>
      (filter === "All" ||
        (filter === "Active"
          ? live(x)
          : filter === "Overdue"
            ? x.overdue
            : x.state === filter)) &&
      [x.id, x.place, x.from, x.description, x.category, x.assignee, x.priority]
        .join(" ")
        .toLowerCase()
        .includes(q.trim().toLowerCase()),
  );
  const action = (op: string, values: Record<string, string> = {}) =>
    void run(op, {
      id: String(focus?.id),
      revision: String(focus?.revision),
      note: note.trim(),
      ...values,
    });
  return (
    <section className="mggHelp">
      <div className="hdLine">
        <div>
          <small>COMMUNITY SERVICES</small>
          <h1>Helpdesk</h1>
          <span>{data?.zone} · Resident complaints and guard reports</span>
        </div>
        <div className="hdLine">
          <button
            disabled={busy}
            onClick={() => {
              show(undefined);
              manage(!team);
              fail("");
              write("");
            }}
          >
            {team ? "Tickets" : "Manage team"}
          </button>
          <button
            disabled={busy}
            onClick={() => (focus ? action("view") : void run())}
          >
            {busy ? "Updating…" : "Refresh"}
          </button>
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
      {team ? (
        <div className="hdCard">
          <h2>Departments & technicians</h2>
          <p>
            Enter a department and a technician’s display name. These names
            appear on assigned tickets. Contact the technician separately.
          </p>
          <form
            className="hdLine"
            onSubmit={(e) => {
              e.preventDefault();
              void run("team", {
                department: dept.trim(),
                technician: name.trim(),
              });
            }}
          >
            <label>
              Department
              <input
                required
                maxLength={60}
                placeholder="Plumbing"
                value={dept}
                onChange={(e) => department(e.target.value)}
              />
            </label>
            <label>
              Technician
              <input
                required
                maxLength={80}
                placeholder="Display name"
                value={name}
                onChange={(e) => tech(e.target.value)}
              />
            </label>
            <button
              className="hdGo"
              disabled={busy || !dept.trim() || !name.trim()}
            >
              Add technician
            </button>
          </form>
          {members.map((m) => (
            <div key={m.id} className="hdLine hdRow">
              <strong>
                {m.department} · {m.technician}
              </strong>
              <button
                disabled={busy}
                onClick={() =>
                  void run("toggle", {
                    id: String(m.id),
                    active: Number(m.active) ? "0" : "1",
                  })
                }
              >
                {Number(m.active) ? "Deactivate" : "Activate"}
              </button>
            </div>
          ))}
        </div>
      ) : focus ? (
        <div key={focus.id + "-" + focus.revision}>
          <button
            disabled={busy}
            onClick={() => {
              show(undefined);
              write("");
              fail("");
            }}
          >
            ← Tickets
          </button>
          <div className="hdGrid">
            <div className="hdCard">
              <small>
                #{focus.id} · {focus.state} · {focus.priority}
              </small>
              <h2>
                {focus.category} · {focus.place}
              </h2>
              <p>
                {focus.from} · {focus.created}
              </p>
              <p className="hdDesc">{focus.description}</p>
              {focus.preferred && <p>Preferred visit · {focus.preferred}</p>}
              {focus.image && (
                <img src={focus.image} alt="Issue attached by reporter" />
              )}
              <h3>{focus.assignee || "Unassigned"}</h3>
              {focus.due && (
                <p className={focus.overdue ? "hdLate" : ""}>
                  Target · {focus.due} {focus.overdue ? " · Overdue" : ""}
                </p>
              )}
              {focus.rating && <strong>Feedback · {focus.rating}/5</strong>}
              {live(focus) && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const f = new FormData(e.currentTarget);
                    action("assign", {
                      team: String(f.get("team")),
                      hours: String(f.get("hours")),
                      priority: String(f.get("priority")),
                    });
                  }}
                >
                  <label>
                    Assign technician
                    <select
                      name="team"
                      required
                      defaultValue={focus.team || ""}
                    >
                      <option value="">Select team member</option>
                      {members
                        .filter((m) => Number(m.active))
                        .map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.department} · {m.technician}
                          </option>
                        ))}
                    </select>
                  </label>
                  {!members.some((m) => Number(m.active)) && (
                    <p>Use Manage team to add a technician first.</p>
                  )}
                  <div className="hdLine">
                    <label>
                      Priority
                      <select name="priority" defaultValue={focus.priority}>
                        {["Low", "Normal", "High", "Urgent"].map((v) => (
                          <option key={v}>{v}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Due in hours
                      <input
                        type="number"
                        required
                        name="hours"
                        min="1"
                        max="720"
                        defaultValue={24}
                      />
                    </label>
                  </div>
                  <button
                    disabled={busy || !members.some((m) => Number(m.active))}
                  >
                    {focus.team ? "Reassign & reset target" : "Assign ticket"}
                  </button>
                </form>
              )}
            </div>
            <div className="hdCard">
              <h2>Activity</h2>
              {focus.history?.map((h, i) => (
                <div className="hdRow" key={i}>
                  <b>
                    {h.role} · {h.action}
                  </b>{" "}
                  <span>{h.at}</span>
                  <p className="hdDesc">{h.note}</p>
                </div>
              ))}
              {focus.state !== "Closed" && (
                <>
                  <label>
                    Message to reporter
                    <textarea
                      maxLength={600}
                      value={note}
                      placeholder="Add an update or describe the fix"
                      onChange={(e) => write(e.target.value)}
                    />
                  </label>
                  <div className="hdLine">
                    <button
                      disabled={!note.trim() || busy}
                      onClick={() => action("comment")}
                    >
                      Send comment
                    </button>
                    {focus.state === "Assigned" && (
                      <button
                        className="hdGo"
                        disabled={busy}
                        onClick={() => action("start")}
                      >
                        Start work
                      </button>
                    )}
                    {focus.state === "In progress" && (
                      <button
                        className="hdGo"
                        disabled={busy || !note.trim()}
                        onClick={() => action("resolve")}
                      >
                        Mark resolved
                      </button>
                    )}
                  </div>
                </>
              )}
              {focus.state === "Resolved" && (
                <p>Waiting for the reporter to confirm or reopen.</p>
              )}
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className="hdStats">
            {["Active", "Open", "Overdue", "Resolved"].map((k) => (
              <button
                key={k}
                aria-pressed={filter === k}
                disabled={busy}
                onClick={() => select(k)}
              >
                <span>{k}</span>
                <b className={k === "Overdue" ? "hdLate" : ""}>
                  {data
                    ? rows.filter((x) =>
                        k === "Active"
                          ? live(x)
                          : k === "Overdue"
                            ? x.overdue
                            : x.state === k,
                      ).length
                    : "–"}
                </b>
              </button>
            ))}
          </div>
          <div className="hdCard">
            <div className="hdLine">
              <input
                type="search"
                aria-label="Search tickets"
                placeholder="Ticket, flat, issue, technician…"
                value={q}
                onChange={(e) => search(e.target.value)}
              />
              <select
                aria-label="Ticket status"
                value={filter}
                onChange={(e) => select(e.target.value)}
              >
                {["Active", "All", "Overdue", ...states].map((k) => (
                  <option key={k}>{k}</option>
                ))}
              </select>
              <button
                disabled={!list.length || busy}
                onClick={() => report(list, data!.zone)}
              >
                Excel · {list.length}
              </button>
            </div>
            {!list.length && (
              <p>
                {busy
                  ? "Loading tickets…"
                  : data
                    ? "No matches. Choose All or clear your search."
                    : "Refresh to load tickets."}
              </p>
            )}
            {list.map((x) => (
              <button
                key={x.id}
                className="hdTicket"
                disabled={busy}
                onClick={() => void run("view", { id: String(x.id) })}
              >
                <div>
                  <small>
                    #{x.id} · {x.priority} {x.attached ? " · Photo" : ""}
                  </small>
                  <h3>
                    {x.category} · {x.place}
                  </h3>
                  <span>{x.description.slice(0, 100)}</span>
                </div>
                <div>
                  <strong>{x.assignee || "Unassigned"}</strong>
                  <br />
                  <span className={x.overdue ? "hdLate" : ""}>
                    {x.overdue ? "Overdue · " : x.due ? "Due · " : "Updated · "}
                    {x.due || x.updated}
                  </span>
                </div>
                <b>{x.state} ›</b>
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
