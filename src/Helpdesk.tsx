import {
  ArrowLeft,
  Users,
  RefreshCw,
  Clock,
  MapPin,
  UserRound,
  CalendarClock,
  MessageSquare,
  CheckCircle2,
  Play,
  Send,
  UserRoundPlus,
  X,
  Expand,
  ChevronRight,
  Paperclip,
  Search,
  Download,
  Inbox,
  AlertCircle,
  ClipboardList,
  Zap,
  Droplets,
  Wrench,
  History,
} from "lucide-react";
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

function date(s: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2})$/.exec(s);
  if (!m) return s;
  const h = Number(m[4]);
  return (
    Number(m[3]) +
    " " +
    [
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "May",
      "Jun",
      "Jul",
      "Aug",
      "Sep",
      "Oct",
      "Nov",
      "Dec",
    ][Number(m[2]) - 1] +
    " " +
    m[1] +
    ", " +
    (h % 12 || 12) +
    ":" +
    m[5] +
    (h < 12 ? " AM" : " PM")
  );
}
function Badge({ value }: { value: string }) {
  return (
    <span className="hdBadge" data-kind={value}>
      {value}
    </span>
  );
}
const events: Record<string, string> = {
  create: "reported the issue",
  assign: "assigned a technician",
  comment: "added a comment",
  start: "started work",
  resolve: "marked as resolved",
  close: "closed the ticket",
  reopen: "reopened the ticket",
};
function Modal({
  title,
  close,
  busy,
  children,
}: {
  title: string;
  close: () => void;
  busy: boolean;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <div className="hdLine">
        <h2>{title}</h2>
        <button
          type="button"
          aria-label="Close"
          disabled={busy}
          onClick={close}
        >
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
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
  const [modal, open] = useState<
    "photo" | "assign" | "resolve" | "start" | null
  >(null);
  const [update, edit] = useState("");
  const top = useRef<HTMLHeadingElement>(null);
  const last = useRef(0);
  function dismiss() {
    open(null);
    edit("");
    fail("");
  }
  useEffect(() => {
    if (focus || team) {
      top.current?.focus({ preventScroll: true });
      top.current?.scrollIntoView({ block: "nearest" });
    } else if (last.current) {
      window.scrollTo(0, last.current);
      last.current = 0;
    }
  }, [focus?.id, team]);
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
        if (!focus) last.current = window.scrollY;
        show(ticket);
        set((old) => ({
          ...d,
          items: [
            ticket,
            ...(old?.items ?? []).filter((x) => x.id !== ticket.id),
          ],
        }));
      }
      if (op === "comment" || !focus) write("");
      dismiss();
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
        .includes(q.trim().replace(/^#/, "").toLowerCase()),
  );
  const action = (op: string, values: Record<string, string> = {}) =>
    void run(op, {
      id: String(focus?.id),
      revision: String(focus?.revision),
      note: op === "comment" ? note.trim() : update.trim(),
      ...values,
    });

  const active = members.filter((m) => Number(m.active));
  const Icon =
    focus?.category === "Electrical"
      ? Zap
      : focus?.category === "Plumbing"
        ? Droplets
        : Wrench;
  function back() {
    manage(false);
    show(undefined);
    write("");
    dismiss();
  }
  return (
    <div className="mggHelp">
      <div className="hdLine">
        <div className="hdFlex">
          {(focus || team) && (
            <button disabled={busy} onClick={back}>
              <ArrowLeft />
              Tickets
            </button>
          )}
          <h1 ref={top} tabIndex={-1}>
            {team
              ? "Helpdesk team"
              : focus
                ? "Ticket #" + focus.id
                : "Helpdesk"}
          </h1>
          {focus && (
            <>
              <Badge value={focus.state} />
              <Badge value={focus.priority} />
            </>
          )}
        </div>
        <div className="hdFlex">
          {!team && !focus && (
            <button
              disabled={busy}
              onClick={() => {
                last.current = window.scrollY;
                manage(true);
                fail("");
              }}
            >
              <Users />
              Manage team
            </button>
          )}
          <button
            disabled={busy}
            onClick={() => (focus ? action("view") : void run())}
          >
            <RefreshCw />
            {busy ? "Updating…" : "Refresh"}
          </button>
        </div>
      </div>
      {!modal && error && <p role="alert">{error}</p>}
      {team ? (
        <div className="hdCard">
          <h2>Departments & technicians</h2>
          <p>
            Enter a department and a technician’s display name. These names
            appear on assigned tickets. Contact the technician separately.
          </p>
          <form
            className="hdLine hdTeam"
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
        <div className="hdGrid" key={focus.id}>
          <div className="hdCard hdIssue">
            <div className="hdFlex">
              <div className="hdIcon">
                <Icon />
              </div>
              <div>
                <h2>{focus.category}</h2>
                <div className="hdFlex">
                  <MapPin />
                  {focus.place}
                </div>
              </div>
            </div>
            <p className="hdDesc">{focus.description}</p>
            <div className="hdFlex hdInfo">
              <UserRound />
              {focus.from}
            </div>
            <div className="hdFlex hdInfo">
              <Clock />
              Reported {date(focus.created)}
            </div>
            {focus.preferred && (
              <div className="hdFlex hdInfo">
                <CalendarClock />
                Preferred visit · {focus.preferred}
              </div>
            )}
            {focus.image && (
              <button className="hdPhoto" onClick={() => open("photo")}>
                <img alt="" src={focus.image} />
                View photo
                <Expand />
              </button>
            )}
            {focus.rating != null && (
              <strong>Reporter rating · {focus.rating}/5</strong>
            )}
          </div>
          <div className="hdCard hdWork">
            <div className="hdLine">
              <h2>Assignment</h2>
              {live(focus) && !!focus.team && (
                <button disabled={busy} onClick={() => open("assign")}>
                  Reassign
                </button>
              )}
            </div>
            <div className="hdFlex">
              <div className="hdIcon">
                <UserRound />
              </div>
              <div>
                <span>Technician</span>
                <strong>{focus.assignee || "Unassigned"}</strong>
              </div>
            </div>
            {focus.due && (
              <div className="hdFlex">
                <div className="hdIcon">
                  <CalendarClock />
                </div>
                <div>
                  <span>Target time</span>
                  <strong className={focus.overdue ? "hdLate" : ""}>
                    {date(focus.due)}
                    {focus.overdue ? " · Overdue" : ""}
                  </strong>
                </div>
              </div>
            )}
            {live(focus) &&
              (focus.state === "Assigned" ? (
                <button
                  className="hdGo"
                  disabled={busy}
                  onClick={() => open("start")}
                >
                  <Play />
                  Start work
                </button>
              ) : focus.state === "In progress" ? (
                <button
                  className="hdGo"
                  disabled={busy}
                  onClick={() => open("resolve")}
                >
                  <CheckCircle2 />
                  Mark resolved
                </button>
              ) : (
                <button
                  className="hdGo"
                  disabled={busy}
                  onClick={() => open("assign")}
                >
                  <UserRoundPlus />
                  Assign technician
                </button>
              ))}
            {focus.state === "Resolved" && (
              <p>Waiting for the reporter to confirm or reopen.</p>
            )}
            {focus.state === "Closed" && <p>This ticket is closed.</p>}
          </div>
          {focus.state !== "Closed" && (
            <form
              className="hdCard hdReply"
              onSubmit={(e) => {
                e.preventDefault();
                if (note.trim()) action("comment");
              }}
            >
              <label>
                Message to reporter
                <textarea
                  rows={3}
                  maxLength={600}
                  value={note}
                  disabled={busy}
                  placeholder="Share a progress update…"
                  onChange={(e) => write(e.target.value)}
                />
              </label>
              <div className="hdLine">
                <span>{note.length}/600</span>
                <button disabled={!note.trim() || busy}>
                  <Send />
                  Send comment
                </button>
              </div>
            </form>
          )}
          <div className="hdCard hdHistory">
            <div className="hdLine">
              <h2 className="hdFlex">
                <History />
                Activity
              </h2>
              <span>Latest first · {data?.zone}</span>
            </div>
            {focus.history
              ?.slice()
              .reverse()
              .map((h, i) => {
                const EventIcon =
                  h.action === "comment"
                    ? MessageSquare
                    : h.action === "assign"
                      ? UserRoundPlus
                      : h.action === "start"
                        ? Play
                        : h.action === "create"
                          ? Inbox
                          : CheckCircle2;
                return (
                  <div className="hdEvent" key={i}>
                    <div className="hdMark">
                      <EventIcon />
                    </div>
                    <div>
                      <div className="hdLine">
                        <strong>
                          {h.role.charAt(0).toUpperCase() + h.role.slice(1)}{" "}
                          {events[h.action] || h.action}
                        </strong>
                        <span>{date(h.at)}</span>
                      </div>
                      {h.note && (
                        <p>
                          {h.action === "assign"
                            ? h.note.replace(
                                /\d{4}-\d\d-\d\d \d\d:\d\d/,
                                (v) => "Due " + date(v),
                              )
                            : h.note}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
          </div>
          {modal && (
            <Modal
              busy={busy}
              close={dismiss}
              title={
                modal === "photo"
                  ? "Ticket photo"
                  : modal === "assign"
                    ? focus.team
                      ? "Reassign ticket"
                      : "Assign technician"
                    : modal === "start"
                      ? "Start work"
                      : "Mark resolved"
              }
            >
              {modal === "photo" ? (
                <img
                  className="hdFull"
                  src={focus.image}
                  alt="Photo from reporter"
                />
              ) : modal === "assign" && !active.length ? (
                <>
                  <p>
                    Add or activate a technician before assigning this ticket.
                  </p>
                  <button
                    onClick={() => {
                      back();
                      manage(true);
                    }}
                  >
                    Manage team
                  </button>
                </>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const f = new FormData(e.currentTarget);
                    if (modal === "resolve" && !update.trim()) return;
                    action(
                      modal,
                      modal === "assign"
                        ? {
                            team: String(f.get("team")),
                            hours: String(f.get("hours")),
                            priority: String(f.get("priority")),
                          }
                        : {},
                    );
                  }}
                >
                  {modal === "assign" && (
                    <>
                      <label>
                        Technician
                        <select
                          name="team"
                          required
                          defaultValue={
                            active.some((m) => m.id === focus.team)
                              ? focus.team
                              : ""
                          }
                        >
                          <option value="">Select technician</option>
                          {active.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.department} · {m.technician}
                            </option>
                          ))}
                        </select>
                      </label>
                      <div className="hdPair">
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
                            name="hours"
                            min="1"
                            max="720"
                            required
                            defaultValue={24}
                          />
                        </label>
                      </div>
                      <p>
                        {focus.team
                          ? "Reassigning resets the deadline and changes the status to Assigned. "
                          : ""}
                        Contact the technician separately.
                      </p>
                    </>
                  )}
                  <label>
                    {modal === "resolve"
                      ? "What was fixed?"
                      : "Note to reporter (optional)"}
                    <textarea
                      rows={3}
                      required={modal === "resolve"}
                      maxLength={600}
                      value={update}
                      onChange={(e) => edit(e.target.value)}
                      placeholder={
                        modal === "resolve"
                          ? "Describe the fix for the reporter"
                          : "Add a short update…"
                      }
                    />
                  </label>
                  {error && <p role="alert">{error}</p>}
                  <div className="hdLine">
                    <button type="button" disabled={busy} onClick={dismiss}>
                      Cancel
                    </button>
                    <button
                      className="hdGo"
                      disabled={busy || (modal === "resolve" && !update.trim())}
                    >
                      {busy
                        ? "Saving…"
                        : modal === "assign"
                          ? focus.team
                            ? "Reassign & reset target"
                            : "Assign ticket"
                          : modal === "start"
                            ? "Start work"
                            : "Send & resolve"}
                    </button>
                  </div>
                </form>
              )}
            </Modal>
          )}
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
                {[
                  k === "Active"
                    ? ClipboardList
                    : k === "Open"
                      ? Inbox
                      : k === "Overdue"
                        ? AlertCircle
                        : CheckCircle2,
                ].map((I) => (
                  <I key={k} />
                ))}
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
              <label className="hdFind">
                <Search />
                <input
                  type="search"
                  aria-label="Search tickets"
                  placeholder="Ticket, flat, issue, technician…"
                  value={q}
                  onChange={(e) => search(e.target.value)}
                />
              </label>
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
                <Download /> Excel · {list.length}
              </button>
            </div>
            {!list.length && (
              <p>
                {busy
                  ? "Loading tickets…"
                  : data
                    ? "No tickets match this view."
                    : "Refresh to load tickets."}
              </p>
            )}
            {data && !busy && !list.length && (filter !== "All" || q) && (
              <button
                onClick={() => {
                  select("All");
                  search("");
                }}
              >
                Show all tickets
              </button>
            )}
            {list.map((x) => (
              <button
                key={x.id}
                className="hdTicket"
                disabled={busy}
                onClick={() => void run("view", { id: String(x.id) })}
              >
                <div>
                  <div className="hdFlex">
                    <small>#{x.id}</small>
                    <strong>{x.category}</strong>
                    {x.attached && <Paperclip aria-label="Photo" />}
                    <Badge value={x.priority} />
                  </div>
                  <p className="hdCut">{x.description}</p>
                  <span>
                    {x.place} · {x.from}
                  </span>
                </div>
                <div>
                  <strong>{x.assignee || "Unassigned"}</strong>
                  <p className={x.overdue ? "hdLate" : ""}>
                    {x.overdue
                      ? "Overdue · "
                      : x.due && live(x)
                        ? "Due · "
                        : "Updated · "}
                    {date(x.due && live(x) ? x.due : x.updated)}
                  </p>
                </div>
                <div className="hdFlex">
                  <Badge value={x.state} />
                  <ChevronRight />
                </div>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
