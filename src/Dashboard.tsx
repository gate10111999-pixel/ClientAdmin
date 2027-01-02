import Amenities from "./Amenities";
import Helpdesk from "./Helpdesk";
import Sos from "./Sos";
import Parking from "./Parking";
import { CarFront } from "lucide-react";
import DailyStaff from "./DailyStaff";
import GuardSetup from "./GuardSetup";
import GuestProfiles from "./GuestProfiles";
import VisitorRegister from "./VisitorRegister";
import AttendanceDashboard from "./Attendance";
import { ClipboardCheck as AttendanceIcon } from "lucide-react";
import ShiftManager from "./ShiftManager";
import { Clock as ShiftClock } from "lucide-react";
import GuardProfile from "./GuardProfile";
import { Pencil as GuardEdit, KeyRound, Files as GuardFiles } from "lucide-react";
import GateManager, {GateChoice} from "./GateManager";
import ResidentDetails from "./ResidentDetails";
import ResidentEdit from "./ResidentEdit";
import { Power as ResidentPower } from "lucide-react";
import {ResidentFields, FlatHistory} from "./ResidentFields";
import PropertyManager from "./PropertyManager";
import GuardFields, { loginName } from "./GuardFields";
import { useEffect, useState, useRef, type FormEvent } from "react";
import {
  LayoutDashboard, ClipboardList,
  Users,
  ShieldCheck,
  Building2,
  LogOut,
  DoorOpen,
  Siren,
  Wrench,
  Megaphone,
  ChartColumn,
  History,
  Plus,
  Menu,
  X,
  Search,
  ArrowRight,
  RefreshCw,
  UserPlus,
  ChevronRight,
  CalendarDays,
  Download,
} from "lucide-react";
import { Brand } from "./Icon";
import { request, type Admin } from "./auth/api";
import "./desk.css";

const nav = [
  ["Overview", LayoutDashboard, "Workspace"],
  ["Visitors", DoorOpen],
  ["Incidents", Siren],
  ["Helpdesk", ClipboardList],
  ["All users", Users, "People & access"],
  ["Security guards", ShieldCheck],
  ["Guard setup", ClipboardList],
  ["Daily staff", Users],
  ["Shift management", ShiftClock],
  ["Residents", Building2],
  ["Property management", Building2, "Community"],
  ["Gate management", DoorOpen],
  ["Vehicle parking", CarFront],
  ["Amenities", CalendarDays],
  ["Maintenance", Wrench],
  ["Notices", Megaphone],
  ["Reports", ChartColumn, "Insights"],
  ["Guard attendance", AttendanceIcon],
  ["Activity log", History],
] as const;
const kinds = [
  "Security guard",
  "Resident",
  "Visitors",
  "Incidents",
  "Maintenance",
  "Notices",
];
const fields: Record<string, string[]> = {
  "Security guard": ["Full name", "Duty note", "Day shift · reception"],
  Resident: ["Full name", "Block / flat", "Block A · 302"],
  Visitors: ["Visitor name", "Visiting / purpose", "A-302 · Guest"],
  Incidents: [
    "Incident title",
    "Location and details",
    "Main gate · Broken light",
  ],
  Maintenance: ["Request title", "Flat and description", "B-201 · Water leak"],
  Notices: ["Notice title", "Message", "Enter your draft here"],
};
const actions: Record<string, string> = {
  Visitors: "Check in visitor",
  Incidents: "Log incident",
  Maintenance: "Add request",
  Notices: "Draft notice",
};
const transitions: Record<string, string> = {
  Draft: "Published", Published: "Withdrawn",
  Active: "Disabled",
  Disabled: "Active",
  Inside: "Exited",
  Open: "Resolved",
};
const labels: Record<string, string> = {
  Draft: "Publish to guards", Published: "Withdraw",
  Active: "Disable",
  Disabled: "Enable",
  Inside: "Check out",
  Open: "Resolve",
};
type Item = {
  id: number;
  kind: string;
  name: string;
  detail: string;
  date: string;
  status: string;
  email?: string;
  username?: string;
};
export type Desk = { site: string; code: number; items: Item[] };
type Props = {
  busy: boolean;
  onLogout: () => void;
  admin: Admin;
  sample?: Desk;
};
const api = "/api/client/desk";
const isUser = (r: Item) => kinds.slice(0, 2).includes(r.kind);
const format = (date: string) =>
  new Date(date).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
function exportReport(rows: Item[]) {
  const lines = [
    ["Category", "Name", "Details", "Status", "Date"],
    ...rows.map((r) => [r.kind, r.name, r.detail, r.status, r.date]),
  ];
  const csv = lines
    .map((line) =>
      line
        .map(
          (v) =>
            '"' +
            (/^[\s=+@-]/.test(v) ? "'" : "") +
            v.replaceAll('"', '""') +
            '"',
        )
        .join(","),
    )
    .join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([csv], { type: "text/csv;charset=utf-8" }),
  );
  a.download = "MYGateGuard-report.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export default function Dashboard({ admin, busy, onLogout, sample }: Props) {
  const [manualVisitors,showManualVisitors]=useState(false);
  const [page, setPage] = useState<string>("Overview"),
    [menu, setMenu] = useState(false),
    [query, search] = useState(""),
    [filter, setFilter] = useState("");
  const [desk, setDesk] = useState<Desk | undefined>(sample),
    [loading, load] = useState(!sample),
    [error, fail] = useState(""),
    [saving, save] = useState(false);
  const [kind, choose] = useState(kinds[0]),
    [target, select] = useState<Item>(),
    [message, warn] = useState("");
  const modal = useRef<HTMLDialogElement>(null);
  async function refresh() {
    if (sample) return;
    load(true);
    fail("");
    try {
      const res = await request(api);
      if (!Array.isArray(res?.data?.items))
        throw Error("Check the community API response.");
      setDesk(res.data);
    } catch (e) {
      setDesk(undefined);
      fail((e as Error).message);
    } finally {
      load(false);
    }
  }
  useEffect(() => {
    void refresh();
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenu(false);
    };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, []);
  const [residentView,showResident]=useState<Item>()
  const [guardView,showGuard]=useState<{id:number,tab:number}>()
  function guardPage(id:number,tab:number){showGuard({id,tab});window.scrollTo(0,0)}
  const [shiftGuard,setShiftGuard]=useState("")
  function go(title: string) {
    setShiftGuard("")
    showGuard(undefined)
    showResident(undefined)
    showManualVisitors(false);
    setPage(title);
    search("");
    setFilter("");
    setMenu(false);
    window.scrollTo(0, 0);
  }
  const [editingLogin, setEditingLogin] = useState(false);
  const [formKey,setFormKey]=useState(0);
  function open(type: string, row?: Item, edit = false) {
    setFormKey(n=>n+1);
    setEditingLogin(edit);
    choose(type);
    select(row);
    warn("");
    modal.current?.showModal();
  }
  const member = kinds.indexOf(kind) < 2;
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (saving) return;
    const data: Record<string, string> = { kind };
    new FormData(e.currentTarget).forEach(
      (v, k) =>
        (data[k] = k.startsWith("password") ? String(v) : String(v).trim()),
    );
    if (editingLogin && target) {
      if (data.password !== data.password_confirmation) return warn("Passwords do not match.");
      data.kind = "guard-login";
      data.id = String(target.id);
    } else if (target)
      Object.assign(data, {
        kind: "status",
        id: String(target.id),
        status: transitions[target.status],
        ...(target.kind==="Notices"?{site:String(desk?.code)}:{}),
      });
    else if (!data.name || (kind==="Resident" && !sample ? !data.unit_id : !data.detail))
      return warn("Please complete both fields.");
    else if (member && data.password !== data.password_confirmation)
      return warn("Passwords do not match.");
    save(true);
    warn("");
    try {
      if (sample && desk) {
        if (
          !target &&
          data.email &&
          desk.items.some(
            (r) => r.email?.toLowerCase() === data.email.toLowerCase(),
          )
        )
          throw Error("This email is already registered.");
        const row = {
          kind: target ? "Activity" : kind,
          id: Date.now(),
          name: target?.name ?? data.name,
          detail: target?.kind ?? data.detail,
          email: data.email, username: data.username,
          status: target
            ? data.status
            : member
              ? "Active"
              : kind === "Visitors"
                ? "Inside"
                : kind === "Notices"
                  ? "Draft"
                  : "Open",
          date: new Date().toISOString(),
        };
        setDesk({
          ...desk,
          items: [
            row,
            ...desk.items.map((r) =>
              r.id === target?.id ? { ...r, status: data.status } : r,
            ),
          ],
        });
      } else {
        await request(api, data);
        await refresh();
      }
      modal.current?.close();
      if (!target) go(member ? "All users" : kind);
    } catch (e) {
      warn((e as Error).message);
    } finally {
      save(false);
    }
  }
  const all = desk?.items ?? [],
    home = page === "Overview",
    report = page === "Reports",
    log = page === "Activity log",
    people = ["All users", "Security guards", "Residents"].includes(page);
  const list = all.filter(
    (r) =>
      home ||
      log ||
      report ||
      (people
        ? isUser(r) &&
          (page === "All users" ||
            r.kind === (page === "Residents" ? "Resident" : "Security guard"))
        : r.kind === page),
  );
  const rows = list.filter(
    (r) =>
      (!filter || r.status === filter) &&
      [r.name, r.detail, r.kind, loginName(desk?.code, r.username) || r.email]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const count = (k: string, s: string) =>
    all.filter((r) => r.kind === k && r.status === s).length;
  const cards = [
    ["Residents", "Resident", "Active", Building2, "Residents"],
    [
      "Security guards",
      "Security guard",
      "Active",
      ShieldCheck,
      "Security guards",
    ],
    ["Visitors inside", "Visitors", "Inside", DoorOpen, "Visitors"],
    ["Open incidents", "Incidents", "Open", Siren, "Incidents"],
  ] as const;
  const add =
    page === "Residents" ? "Resident" : people || home ? kinds[0] : page;
  return (
    <div className="desk">
      {menu && (
        <button
          className="shade"
          aria-label="Close menu"
          onClick={() => setMenu(false)}
        />
      )}
      <aside className={menu ? "visible" : ""}>
        <div className="logo">
          <Brand />
          <button
            aria-label="Close navigation"
            className="mobile"
            onClick={() => setMenu(false)}
          >
            <X />
          </button>
        </div>
        <nav>
          {nav.map(([name, Icon, section]) => (
            <div key={name}>
              {section && <small>{section}</small>}
              <button
                aria-current={page === name ? "page" : undefined}
                onClick={() => go(name)}
              >
                <Icon />
                {name}
                {name === "Incidents" && count(name, "Open") > 0 && (
                  <em>{count(name, "Open")}</em>
                )}
              </button>
            </div>
          ))}
        </nav>
        <button className="out" disabled={busy} onClick={onLogout}>
          <LogOut />
          {busy ? "Signing out…" : "Sign out"}
        </button>
      </aside>
      <div className="work">
        <header>
          <button
            className="mobile"
            aria-label="Open navigation"
            onClick={() => setMenu(true)}
          >
            <Menu />
          </button>
          <Building2 />
          <b>{desk?.site || "Client workspace"}</b>
          <span className="code">{desk && "ID " + desk.code}</span>
          <div className="identity">
            <i>{admin.name.slice(0, 1).toUpperCase()}</i>
            <div>
              {admin.name}
              <span>Client Admin</span>
            </div>
          </div>
        </header>
        <main>
          {!sample && desk && <Sos key={desk.code} history={page==="Incidents"}/>}
          {sample && (
            <p className="demo">
              Preview only · Use fictional details. Changes reset on reload.
            </p>
          )}
          {page === "Amenities" ? (sample ? <p>Sign in to manage amenities.</p> : desk && <Amenities key={desk.code}/>) : page === "Helpdesk" ? (sample ? <p>Sign in to manage tickets.</p> : desk && <Helpdesk key={desk.code}/>) : page === "Vehicle parking" ? (sample ? <p>Sign in to manage parking.</p> : <Parking/>) : page === "Daily staff" ? (sample ? <p>Sign in to manage daily staff.</p> : <DailyStaff/>) : page === "Guard setup" ? (sample ? <p>Sign in to manage guard settings.</p> : <GuardSetup/>) : guardView ? <GuardProfile key={guardView.id} record={guardView.id} initial={guardView.tab} back={()=>{showGuard(undefined);void refresh()}}/> : residentView ? <ResidentDetails key={residentView.id} record={residentView.id} status={residentView.status} back={()=>{showResident(undefined);void refresh()}}/> : page === "Visitors" && !sample && !manualVisitors ? <VisitorRegister manual={()=>{showManualVisitors(true);void refresh()}}/> : page === "Guard attendance" ? (sample ? <p>Sign in to view attendance.</p> : <AttendanceDashboard/>) : page === "Shift management" ? (sample ? <p>Sign in to manage shifts.</p> : <ShiftManager key={shiftGuard} guard={shiftGuard} refresh={refresh}/>) : page === "Gate management" ? (sample ? <p>Sign in to manage gates.</p> : <GateManager items={desk?.items??[]} refresh={refresh}/>) : page === "Property management" ? <>
            <div className="heading"><div><h1>Property management</h1></div></div>
            {sample ? <p>Sign in to manage properties.</p> :
              desk ? <><GuestProfiles/><PropertyManager site={desk.site}/></> :
              <p role="status">{error || "Loading community…"}</p>}
          </> : <>
          {page==="Visitors" && !sample && <button className="vr-return" onClick={()=>showManualVisitors(false)}>← Visitor register</button>}
          <div className="heading">
            <div>
              <h1>{home ? "Community overview" : page}</h1>
              <span>
                <CalendarDays />
                {new Date().toLocaleDateString("en-IN", {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                })}
              </span>
            </div>
            {!sample && (
              <button aria-label="Refresh" disabled={loading} onClick={refresh}>
                <RefreshCw className={loading ? "spin" : ""} />
              </button>
            )}
            {!log &&
              desk &&
              (report ? (
                <button className="primary" onClick={() => exportReport(rows)}>
                  <Download />
                  Export CSV
                </button>
              ) : (
                <button
                  className="primary"
                  disabled={loading}
                  onClick={() => open(add)}
                >
                  <Plus />
                  {page==="Residents" ? "Add resident" : actions[add] || "Add user"}
                </button>
              ))}
          </div>
          {error && (
            <p role="alert">
              {error} Check the MYGateGuard Laravel setup, then refresh.
            </p>
          )}
          {loading && !desk && <p role="status">Loading community…</p>}
          {desk && (
            <>
              {(home || report) && (
                <div className="cards">
                  {cards.map(([title, k, s, Icon, dest]) => (
                    <button
                      key={k}
                      onClick={() => {
                        go(dest);
                        setFilter(s);
                      }}
                    >
                      <i>
                        <Icon />
                      </i>
                      <span>{title}</span>
                      <b>{count(k, s)}</b>
                      <ChevronRight />
                    </button>
                  ))}
                </div>
              )}
              {page==="Notices"&&<section style={{background:"#e5f6f0",color:"#105b50",padding:"16px 20px",borderRadius:14,display:"flex",gap:12,alignItems:"center"}}>
                <Megaphone style={{flexShrink:0}}/><div><strong>Guard dashboard</strong><div>Save a draft, then choose Publish to guards. The five latest published notices appear on the next refresh. Withdraw a notice to remove it.</div></div>
              </section>}
              <div className={home ? "split" : ""}>
                <section>
                  <div className="sectiontitle">
                    <h2>
                      {home
                        ? "Recent activity"
                        : report
                          ? "Community records"
                          : log
                            ? "Account and gate activity"
                            : people
                              ? (page==="Residents"?"Resident directory":"User directory")
                              : page === "Notices"
                                ? "Guard notices"
                                : page + " register"}
                    </h2>
                    {home ? (
                      <button onClick={() => go("Activity log")}>
                        View all <ArrowRight />
                      </button>
                    ) : (
                      <span>{rows.length} records</span>
                    )}
                  </div>
                  {!home && (
                    <div className="tools">
                      <label>
                        <Search />
                        <input
                          aria-label="Search records"
                          value={query}
                          onChange={(e) => search(e.target.value)}
                          placeholder="Search records…"
                        />
                      </label>
                      <select
                        aria-label="Filter status"
                        value={filter}
                        onChange={(e) => setFilter(e.target.value)}
                      >
                        <option value="">All statuses</option>
                        {Array.from(
                          new Set([...list.map((r) => r.status), filter]),
                        )
                          .filter(Boolean)
                          .map((s) => (
                            <option key={s}>{s}</option>
                          ))}
                      </select>
                    </div>
                  )}
                  {!rows.length ? (
                    <div className="empty">
                      <History />
                      <h2>
                        {list.length
                          ? "No matching records"
                          : "No activity yet"}
                      </h2>
                      <p>
                        {list.length
                          ? "Try a different search or status."
                          : "New records will appear here."}
                      </p>
                    </div>
                  ) : (
                    <div className="table">
                      <table>
                        <thead>
                          <tr>
                            <th>{people ? "User" : "Name / item"}</th>
                            <th>{people ? "Assignment" : "Details"}</th>
                            <th>Status</th>
                            <th>Created</th>
                            {!home && !report && !log && <th />}
                          </tr>
                        </thead>
                        <tbody>
                          {rows.slice(0, home ? 6 : undefined).map((r) => (
                            <tr key={r.id}>
                              <td>
                                {!sample && r.kind==="Security guard" ? <button className="rd-link" onClick={()=>guardPage(r.id,0)}>{r.name}</button> : !sample && r.kind==="Resident" ? <button className="rd-link" onClick={()=>{showResident(r);window.scrollTo(0,0)}}>{r.name}</button> : <b>{r.name}</b>}
                                <span>
                                  {r.kind}
                                  {people && " · " + (loginName(desk?.code, r.username) || (r.kind === "Security guard" ? "Set login" : r.email))}
                                </span>
                              </td>
                              <td style={r.kind==="Notices"?{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}:undefined}>{r.detail}</td>
                              <td>
                                <em className={r.status}>{r.status}</em>
                              </td>
                              <td>{format(r.date)}</td>
                              {!home && !report && !log && (
                                <td>
                                  {!sample && r.kind==="Security guard" && <div className="re-actions">
      <button title="Edit profile" aria-label={"Edit "+r.name} onClick={()=>guardPage(r.id,1)}><GuardEdit/></button>
      <button title="Shift roster" aria-label={"Shifts for "+r.name} onClick={()=>{go("Shift management");setShiftGuard(String(r.id))}}><ShiftClock/></button>
      <button title="Assign gates" aria-label={"Gates for "+r.name} onClick={()=>guardPage(r.id,3)}><DoorOpen/></button>
      <button title="Documents" aria-label={"Documents for "+r.name} onClick={()=>guardPage(r.id,2)}><GuardFiles/></button>
      {r.status==="Active" && <button title={r.username?"Reset login":"Set login"} aria-label={"Manage login for "+r.name} onClick={()=>open(r.kind,r,true)}><KeyRound/></button>}
      {labels[r.status] && <button title={labels[r.status]} aria-label={labels[r.status]+" "+r.name} className={r.status==="Active"?"re-off":"re-on"} onClick={()=>open(r.kind,r)}><ResidentPower/></button>}
    </div>}
                                  {!sample && r.kind==="Resident" && <div className="re-actions">
    <ResidentEdit record={r.id} name={r.name} refresh={refresh}/>
    <FlatHistory record={r.id} name={r.name} refresh={refresh}/>
    {labels[r.status] && <button title={labels[r.status]+" resident"} aria-label={labels[r.status]+" "+r.name} className={r.status==="Active"?"re-off":"re-on"} onClick={()=>open(r.kind,r)}><ResidentPower/></button>}
    </div>}
                                  {(sample || (r.kind!=="Resident" && r.kind!=="Security guard")) && labels[r.status] && (
                                    <button onClick={() => open(r.kind, r)}>
                                      {labels[r.status]}
                                    </button>
                                  )}
                                </td>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
                {home && (
                  <section className="quick">
                    <div className="illustration">
                      <h2>Quick actions</h2>
                    </div>
                    {[
                      [UserPlus, "Add resident", "Resident"],
                      [ShieldCheck, "Add security guard", "Security guard"],
                      [DoorOpen, "Check in visitor", "Visitors"],
                      [Siren, "Log incident", "Incidents"],
                    ].map(([Icon, label, k]) => (
                      <button key={String(k)} onClick={() => open(String(k))}>
                        <Icon />
                        {String(label)}
                        <ChevronRight />
                      </button>
                    ))}
                  </section>
                )}
              </div>
            </>
          )}
          </>}
        </main>
      </div>
      <dialog
        className={!target && kind==="Resident" && !sample ? "re-create" : undefined}
        ref={modal}
        aria-labelledby="dialogTitle"
        onCancel={(e) => {
          if (saving) e.preventDefault();
        }}
        onClose={() => modal.current?.querySelector("form")?.reset()}
      >
        <form key={formKey} onSubmit={submit}>
          <div className="sectiontitle">
            <h2 id="dialogTitle">
              {target
                ? (editingLogin ? "Set login" : labels[target.status]) + " · " + target.name
                : kind==="Resident" ? "Add resident" : actions[kind] || "Create user"}
            </h2>
            <button
              type="button"
              disabled={saving}
              aria-label="Close"
              onClick={() => modal.current?.close()}
            >
              <X />
            </button>
          </div>
          {editingLogin && target ? (
            <GuardFields clientId={desk?.code} key={target.id} username={target.username} />
          ) : target ? (
            <p>
              {target.kind==="Notices" ? <>
                <strong>{target.status==="Draft"?"Publish to all guards in this community?":"Remove this notice from guard dashboards?"}</strong>
                <span style={{display:"block",padding:16,background:"#edf8f4",borderRadius:12,marginBlock:12,whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{target.detail}</span>
                Changes appear on the next dashboard refresh.
              </> : <>Change status from {target.status} to {transitions[target.status]}?</>}
            </p>
          ) : (
            <>
              {member && (
                <label>
                  Account type
                  <select value={kind} onChange={(e) => choose(e.target.value)}>
                    {kinds.slice(0, 2).map((k) => (
                      <option key={k}>{k}</option>
                    ))}
                  </select>
                </label>
              )}
              <label>
                {fields[kind][0]}
                <input name="name" required maxLength={120} />
              </label>
              {kind==="Resident" && !sample ? <ResidentFields/> : (
              <label>
                {fields[kind][1]}
                {kind==="Notices"?<textarea name="detail" required maxLength={300} rows={4} style={{font:"inherit",border:"1px solid #c3d9d1",borderRadius:12,padding:12,width:"100%"}} placeholder="Write a short update for guards"/>:<input
                  key={kind}
                  name="detail"
                  required
                  maxLength={300}
                  placeholder={fields[kind][2]}
                />}
              </label>)}
              {kind === "Security guard" ? <GuardFields clientId={desk?.code} /> : member && (
                <>
                  <label>
                    Email for sign-in
                    <input name="email" type="email" required maxLength={254} />
                  </label>
                  <label>
                    Mobile with country code
                    <input
                      name="mobile"
                      type="tel"
                      placeholder="+91…"
                      pattern="[+][1-9][0-9]{7,14}"
                      required
                    />
                  </label>
                  <label>
                    Password · 12–72 characters
                    <input
                      name="password"
                      autoComplete="new-password"
                      type="password"
                      minLength={12}
                      maxLength={72}
                      required
                    />
                  </label>
                  <label>
                    Confirm password
                    <input
                      name="password_confirmation"
                      type="password"
                      autoComplete="new-password"
                      required
                    />
                  </label>
                  <p>
                    {sample
                      ? "Use a fictional password for this preview."
                      : "Member sign-in needs community ID " +
                        desk?.code +
                        ", email and password. No invitation is sent."}
                  </p>
                </>
              )}
            </>
          )}
          {!sample && kind==="Visitors" && <GateChoice exit={!!target}/>}
          {message && <p role="alert">{message}</p>}
          <button className="primary" disabled={saving}>
            {saving
              ? "Saving…"
              : target
                ? (target.kind==="Notices"?labels[target.status]:"Confirm")
                : member
                  ? (kind==="Resident" ? "Create resident" : "Create account")
                  : actions[kind]}
          </button>
        </form>
      </dialog>
    </div>
  );
}
