import { useEffect, useRef, useState } from "react";
import {
  RefreshCw,
  Download,
  Search,
  X,
  Users,
  Clock3,
  CheckCircle2,
  LogIn,
  LogOut,
  XCircle,
  TimerOff,
  SlidersHorizontal,
  ChevronRight,
  ChevronLeft,
  ArrowUpRight,
  BookOpen,
} from "lucide-react";
import { request } from "./auth/api";
import { workbook } from "./visitorExcel";
import "./visitorRegister.css";

type Job={id:number;name:string;work:string;gate:number;guard:number};
function ServiceInbox({site,refresh}:{site:number;refresh:()=>void}){
  const [jobs,setJobs]=useState<Job[]>([]),[message,note]=useState(""),[saving,lock]=useState(false);
  const url="/api/client/desk/service-visits";
  const seq=useRef(0);
  useEffect(()=>{
    let active=true;
    async function read(){
      if(document.hidden||saving)return;
      const n=++seq.current;
      try{
        const {data}=await request(url);
        if(active&&n===seq.current){
          if(data.site!==site)throw Error("Community changed. Reload the page.");
          setJobs(data.items);
          note("");
        }
      }catch(e){if(active&&n===seq.current){setJobs([]);note((e as Error).message)}}
    }
    void read();
    const timer=setInterval(read,15000);
    return ()=>{active=false;clearInterval(timer)};
  },[site,saving]);
  async function decide(j:Job,status:string){
    if(saving||!confirm((status==="approved"?"Approve":"Reject")+" common-area visit #"+j.id+" for "+j.name+"?"))return;
    lock(true);seq.current++;
    try{
      await request(url+"/"+j.id,{site:String(site),status});
      setJobs(list=>list.filter(x=>x.id!==j.id));refresh();
    }catch(e){window.alert((e as Error).message)}
    finally{lock(false)}
  }
  if(!message&&!jobs.length)return null;
  return <section style={{padding:20,borderRadius:16,background:"#eefaf6",border:"1px solid #a7d9ca",marginBlock:16}}>
    <strong>Common area approvals · {jobs.length}</strong>
    {message&&<p role="alert">{message}</p>}
    {jobs.map(j=><div className="vr-flex" key={j.id} style={{paddingBlock:14,gap:12,flexWrap:"wrap"}}>
      <div style={{flex:"1 1 240px",overflowWrap:"anywhere"}}><strong>{j.name} · #{j.id}</strong><p>{j.work}</p><small>Gate #{j.gate} · Guard #{j.guard} · No flat access</small></div>
      <button disabled={saving} onClick={()=>void decide(j,"rejected")}>Reject</button>
      <button disabled={saving} className="primary" onClick={()=>void decide(j,"approved")}>Approve</button>
    </div>)}
  </section>
}
const path = "/api/client/desk/visitor-register";
type Flat = {
  parcel?:{pieces:number|null;received:number|null;received_by:number|null;collected:number|null;collected_by:number|null}|null;
  id: string;
  blockId: string;
  block: string | null;
  floor: string | null;
  number: string;
  status: string;
  decision: number | null;
};
type Visit = {
  trip?:string|null;
  company?:string|null;
  reason?:string|null;allowExit?:boolean;alertAt?:number|null;entryBy?:string|null;exitBy?:string|null;
  id: string;
  source: string;
  photo: string | null;
  name: string;
  phone: string | null;
  people: number | null;
  vehicle: string | null;
  plate: string | null;
  type: string;
  guardId: string;
  guard: string | null;
  gateId: string;
  gate: string | null;
  shift: number | null;
  time: number;
  expires: number | null;
  flats: Flat[];
  status: string | null;
  detail: string | null;
  entered: number | null;
  exited: number | null;
  exitGate: string | null;
};
type Data = {
  site:number;
  zone: string;
  from: string;
  to: string;
  today: string;
  todayStart: number;
  tomorrow: number;
  now: number;
  rows: Visit[];
};
const labels: Record<string, string> = {
  gate_drop:"Awaiting parcel", pickup:"At gate", collected:"Collected", drop_expired:"Drop expired",
  pending: "Pending",
  approved: "Approved",
  entered:"Entry recorded",
  inside: "Inside",
  exited: "Checked out",
  rejected: "Rejected",
  expired: "No response",
  unknown: "Unknown",
};
const stats = [
  ["today", "Today", Users],
  ["pending", "Pending", Clock3],
  ["approved", "Approved", CheckCircle2],
  ["inside", "Inside", LogIn],
  ["exited", "Checked out", LogOut],
  ["rejected", "Rejected", XCircle],
  ["expired", "No response", TimerOff],
] as const;
const initial = {
  query: "",
  type: "",
  block: "",
  unit: "",
  guard: "",
  gate: "",
  status: "",
  source: "",
};
function flat(f: Flat) {
  return [f.block, f.floor, f.number].filter(Boolean).join(" · ");
}
function cap(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
function stamp(t: number | null, zone: string) {
  if (t == null) return "";
  return new Date(t * 1000).toLocaleString("en-GB", {
    timeZone: zone,
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
}
function duration(r: Visit, now: number) {
  if (!r.entered || (!r.exited && r.status !== "inside")) return "";
  const min = Math.floor(Math.max(0, (r.exited ?? now) - r.entered) / 60);
  return min < 1
    ? "< 1 min"
    : (min >= 60 ? Math.floor(min / 60) + " h " : "") + (min % 60) + " min";
}
function states(r: Visit) {
  return [
    ...new Set(
      r.flats.length ? r.flats.map((f) => f.status) : [r.status || "unknown"],
    ),
  ];
}
function chip(key: string) {
  return (
    <span className="vr-badge" key={key} data-tone={key}>
      {labels[key] || cap(key)}
    </span>
  );
}
function photo(r: Visit) {
  return (
    <div className="vr-pic">
      {r.name.charAt(0).toUpperCase()}
      {r.photo && (
        <img
          key={r.id}
          loading="lazy"
          alt=""
          src={path + "/photo/" + r.photo}
          onError={(e) => {
            e.currentTarget.hidden = true;
          }}
        />
      )}
    </div>
  );
}
function save(rows: Visit[], data: Data) {
  const date = (v: number | null) => stamp(v, data.zone);
  const matrix = [
    [
      "Reference",
      "Source",
      "Registered",
      "Time zone",
      "Name",
      "Phone",
      "People",
      "Type",
      "Company",
      "Trip",
      "Flat / purpose",
      "Status",
      "Decision time",
      "Guard",
      "Entry gate",
      "Exit gate",
      "Shift",
      "Vehicle",
      "Plate",
      "Entered",
      "Exited",
      "Time spent",
      "Request expires",
    ],
  ];
  for (const r of rows)
    matrix.push([
      r.id,
      r.source,
      date(r.time),
      data.zone,
      r.name,
      r.phone ?? "",
      String(r.people ?? ""),
      cap(r.type),
      r.company??"",
      r.trip?cap(r.trip):"",
      [r.flats.map(flat).join(" | "),r.detail].filter(Boolean).join(" · "),
      r.flats.map((f) => labels[f.status] ?? f.status).join(" | ") ||
        labels[r.status || "unknown"] ||
        "",
      r.flats.map((f) => date(f.decision) || "—").join(" | "),
      r.guard ?? "",
      r.gate ?? "",
      r.exitGate ?? "",
      String(r.shift ?? ""),
      r.vehicle ?? "",
      r.plate ?? "",
      date(r.entered),
      date(r.exited),
      duration(r, data.now),
      date(r.expires),
    ]);
  const link = document.createElement("a");
  link.href = URL.createObjectURL(workbook(matrix));
  link.download = "Visitors-" + data.from + "-" + data.to + ".xlsx";
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}
function Detail({
  row: r,
  refresh,
  data,
  close,
}: {
  refresh:()=>void;
  row: Visit;
  data: Data;
  close: () => void;
}) {
  const [reason,setReason]=useState('');
  const [saving,setSaving]=useState(false);
  const [problem,setProblem]=useState('');
  async function checkout(){
    if(!reason.trim()||saving||!window.confirm('Record check-out now for '+r.name+' ('+r.id+')?'))return;
    setSaving(true);
    try{
      await request(path+'/'+r.id.slice(1)+'/checkout',{site:String(data.site),reason:reason.trim()});
      close();refresh();
    }catch(e){setProblem((e as Error).message);setSaving(false)}
  }
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  const date = (v: number | null) => stamp(v, data.zone);
  const facts = [
    ["Company",r.company],
    ["Trip",r.trip?cap(r.trip):null],
    ["Mobile", r.phone],
    ["People", r.people],
    ["Vehicle", r.vehicle ? cap(r.vehicle) : null],
    ["Registration", r.plate],
    ["Guard", r.guard],
    ["Shift ID", r.shift],
    ["Entry gate", r.gate],
    ["Exit gate", r.exitGate],
    ["Entry by",r.entryBy],["Exit by",r.exitBy],["Exit note",r.reason],
    ["Entry time", date(r.entered)],
    ["Exit time", date(r.exited)],
    ["Time spent", duration(r, data.now)],
    ["Request deadline", date(r.expires)],
  ];
  return (
    <dialog
      className="vr-modal"
      ref={ref}
      aria-labelledby="vr-name"
      onClose={close}
    >
      <div className="vr-flex">
        <strong>
          Visit #{r.id} · {r.source}
        </strong>
        <button aria-label="Close details" onClick={() => ref.current?.close()}>
          <X />
        </button>
      </div>
      <div className="vr-profile">
        {photo(r)}
        <div>
          <h2 id="vr-name">{r.name}</h2>
          <p>
            {cap(r.type)} · {date(r.time)}
          </p>
          {states(r).map(chip)}
        </div>
      </div>
      {r.allowExit && <section>
        <label>Verified departure · reason
          <input style={{width:"100%",padding:12}} value={reason} maxLength={200} disabled={saving} onChange={e=>setReason(e.target.value)} placeholder="Why are you closing this visit?"/>
        </label>
        <button disabled={saving||!reason.trim()} onClick={checkout}>Check out now</button>
        {problem && <p role="alert">{problem}</p>}
      </section>}
      <h3>{r.flats.length ? "Flat approvals" : "Visit details"}</h3>
      {r.flats.map((f) => (
        <div key={f.id} className="vr-dest">
          <div>
            {flat(f)}
            {f.parcel?.received && <small>{f.parcel.pieces} parcel(s) · Received {date(f.parcel.received)} · Guard #{f.parcel.received_by}</small>}
            {f.parcel?.collected && <small>Collected {date(f.parcel.collected)} · Guard #{f.parcel.collected_by}</small>}
            {f.decision && <small>Decision · {date(f.decision)}</small>}
          </div>
          {chip(f.status)}
        </div>
      ))}
      {r.detail && <p>{r.detail}</p>}
      <dl>
        {facts.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v || "—"}</dd>
          </div>
        ))}
      </dl>
      <small>
        Times in {data.zone}. A request alone does not confirm entry.
      </small>
    </dialog>
  );
}
export default function VisitorRegister({ manual }: { manual: () => void }) {
  const [data, setData] = useState<Data>(),
    [err, setErr] = useState(""),
    [busy, setBusy] = useState(false),
    [filters, set] = useState(initial),
    [advanced, show] = useState(false),
    [selected, view] = useState(""),
    [page, setPage] = useState(1),
    [dates, setDates] = useState({ from: "", to: "" });
  const seq = useRef(0),
    clockOffset = useRef(0);
  async function load(period?: typeof dates, reset = false) {
    const n = ++seq.current;
    setBusy(true);
    setErr("");
    try {
      const resp = await request(
        path + (period?.from ? "?" + new URLSearchParams(period) : ""),
      );
      if (n !== seq.current) return;
      const d: Data = resp?.data;
      if (!Array.isArray(d?.rows)) throw Error("Unexpected visitor response.");
      clockOffset.current = d.now - Math.floor(Date.now() / 1000);
      setData(d);
      setDates({ from: d.from, to: d.to });
      if (reset) {
        set(initial);
        setPage(1);
      }
    } catch (e) {
      if (n === seq.current) {
        setData(undefined);
        setErr((e as Error).message);
      }
    } finally {
      if (n === seq.current) setBusy(false);
    }
  }
  useEffect(() => {
    void load();
    return () => {
      seq.current++;
    };
  }, []);
  useEffect(() => {
    if (!data) return;
    const tick = () => {
      if (!document.hidden)
        setData((d) => {
          if (!d) return d;
          const now = Math.floor(Date.now() / 1000) + clockOffset.current;
          return {
            ...d,
            now,
            rows: d.rows.map((r) =>
              r.expires && r.expires <= now
                ? {
                    ...r,
                    status:r.type==="service"&&!r.flats.length&&["pending","approved"].includes(r.status??"")?"expired":r.status,
                    flats: r.flats.map((f) =>
                      f.status === "pending" ? { ...f, status: "expired" } : f.status === "gate_drop" ? {...f,status:"drop_expired"} : f,
                    ),
                  }
                : r,
            ),
          };
        });
    };
    const timer = setInterval(tick, 15000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [data?.from, data?.to]);
  const all = data?.rows ?? [];
  const f = filters;
  function change(patch: Partial<typeof initial>) {
    set({ ...f, ...patch });
    setPage(1);
  }
  function options(
    key: keyof typeof initial,
    label: string,
    pairs: [string, string][],
  ) {
    const opts = Array.from(new Map(pairs.filter((x) => x[0])).entries()).sort(
      (a, b) => a[1].localeCompare(b[1], undefined, { numeric: true }),
    );
    return (
      <select
        aria-label={label}
        value={f[key]}
        onChange={(e) =>
          change({
            [key]: e.target.value,
            ...(key === "block" ? { unit: "" } : {}),
          })
        }
      >
        <option value="">{label}</option>
        {opts.map(([id, text]) => (
          <option key={id} value={id}>
            {text}
          </option>
        ))}
      </select>
    );
  }
  const relevant = (d: Flat) =>
    (!f.block || f.block === d.blockId) && (!f.unit || f.unit === d.id);
  const query = f.query.trim().toLowerCase().replace(/^#/, "");
  const base = all.filter(
    (r) =>
      (!f.type || r.type === f.type) &&
      (!f.source || f.source === r.source) &&
      (!f.gate || r.gateId === f.gate) &&
      (!f.guard || r.guardId === f.guard) &&
      (!(f.block || f.unit) || r.flats.some(relevant)) &&
      (!query ||
        [
          r.name, r.company, r.trip,
          r.id,
          r.phone,
          r.plate,
          r.detail,
          r.guard,
          r.gate,
          ...r.flats.map(flat),
        ]
          .join(" ")
          .toLowerCase()
          .includes(query)),
  );
  function matches(r: Visit, status: string) {
    if (!status) return true;
    if (status === "today")
      return !!data && r.time >= data.todayStart && r.time < data.tomorrow;
    return r.flats.length
      ? r.flats.some((d) => relevant(d) && d.status === status)
      : r.status === status;
  }
  const rows = base.filter((r) => matches(r, f.status));
  const limit = 12,
    pages = Math.max(1, Math.ceil(rows.length / limit)),
    current = Math.min(page, pages);
  const chosen = all.find((r) => r.id === selected);
  const flats = all.flatMap((r) => r.flats);
  const dirty = !!data && (dates.from !== data.from || dates.to !== data.to);
  return (
    <div className="vr">
      <div className="vr-flex vr-head">
        <div>
          <h1>Visitors</h1>
          <span>Guard requests and manual gate entries</span>
        </div>
        <button onClick={manual}>
          <BookOpen />
          Manual entries
        </button>
        <button
          disabled={busy}
          onClick={() =>
            void load(data ? { from: data.from, to: data.to } : undefined)
          }
          aria-label="Refresh visitor register"
        >
          <RefreshCw className={busy ? "spin" : ""} />
        </button>
        <button
          disabled={busy || !rows.length || dirty}
          className="primary"
          onClick={() => data && save(rows, data)}
        >
          <Download />
          Export Excel
        </button>
      </div>
      {data&&<ServiceInbox key={data.site} site={data.site} refresh={()=>void load({from:data.from,to:data.to})}/>}
      <form
        className="vr-flex vr-range"
        onSubmit={(e) => {
          e.preventDefault();
          void load(dates, true);
        }}
      >
        <label>
          From
          <input
            type="date"
            required
            value={dates.from}
            onChange={(e) => setDates({ ...dates, from: e.target.value })}
          />
        </label>
        <label>
          To
          <input
            type="date"
            required
            min={dates.from}
            value={dates.to}
            onChange={(e) => setDates({ ...dates, to: e.target.value })}
          />
        </label>
        <button disabled={busy}>Apply dates</button>
        <button
          type="button"
          onClick={() => void load(undefined, true)}
          disabled={busy}
        >
          Last 7 days
        </button>
        <span>{dirty ? "Apply dates to update the report" : data?.zone}</span>
      </form>
      {err && <p role="alert">{err}</p>}
      {busy && <p role="status">Loading visitors…</p>}
      {data && (
        <>
          <div className="vr-stats">
            {stats.map(([id, title, Icon]) => (
              <button
                key={id}
                aria-pressed={f.status === id}
                data-tone={id}
                onClick={() => change({ status: f.status === id ? "" : id })}
              >
                <Icon />
                <b>{base.filter((r) => matches(r, id)).length}</b>
                <span>{title}</span>
              </button>
            ))}
          </div>
          <div className="vr-panel">
            <div className="vr-flex vr-tools">
              <label>
                <Search />
                <input
                  aria-label="Search visitors"
                  placeholder="Name, mobile, flat or vehicle"
                  value={f.query}
                  onChange={(e) => change({ query: e.target.value })}
                />
              </label>
              {options(
                "type",
                "All types",
                all.map((r) => [r.type, cap(r.type)]),
              )}
              {options(
                "status",
                "All statuses",
                [...stats.map(([id, name]):[string,string] => [id, name]),...["gate_drop","pickup","collected","drop_expired"].map((id):[string,string]=>[id,labels[id]])],
              )}
              <button aria-expanded={advanced} onClick={() => show(!advanced)}>
                <SlidersHorizontal />
                Filters
                {[f.block, f.unit, f.guard, f.gate, f.source].some(Boolean)
                  ? " •"
                  : ""}
              </button>
              {Object.values(f).some(Boolean) && (
                <button onClick={() => change(initial)}>Reset</button>
              )}
            </div>
            {advanced && (
              <div className="vr-flex vr-more">
                {options(
                  "block",
                  "All blocks",
                  flats.map((d) => [d.blockId, d.block ?? ""]),
                )}
                {options(
                  "unit",
                  "All flats",
                  flats
                    .filter((d) => !f.block || d.blockId === f.block)
                    .map((d) => [d.id, flat(d)]),
                )}
                {options(
                  "guard",
                  "All guards",
                  all.map((r) => [r.guardId, r.guard ?? ""]),
                )}
                {options(
                  "gate",
                  "All entry gates",
                  all.map((r) => [r.gateId, r.gate ?? ""]),
                )}
                {options("source", "All sources", [
                  ["Guard", "Guard app"],
                  ["Manual", "Manual"],
                ])}
              </div>
            )}
            <div className="table">
              <table>
                <thead>
                  <tr>
                    {[
                      "Visitor",
                      "Flat / purpose",
                      "Type",
                      "Status",
                      "Registered",
                      "Guard / gate",
                      "",
                    ].map((col) => (
                      <th key={col}>{col}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows
                    .slice((current - 1) * limit, current * limit)
                    .map((r) => (
                      <tr key={r.id}>
                        <td>
                          <div className="vr-who">
                            {photo(r)}
                            <div>
                              <strong>{r.name}</strong>{(r.type==="service"||r.type==="other")&&r.detail?<small>{r.detail}</small>:r.company && <small>{r.company}{r.trip?" · "+cap(r.trip):""}</small>}
                              <span>
                                {r.phone
                                  ? "•••• " + r.phone.slice(-4)
                                  : r.source}{" "}
                                · #{r.id}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td>
                          {r.flats.length
                            ? r.flats
                                .map((d) =>
                                  [d.block, d.number]
                                    .filter(Boolean)
                                    .join(" · "),
                                )
                                .join(", ")
                            : r.detail || "—"}
                        </td>
                        <td>{cap(r.type)}</td>
                        <td>{states(r).map(chip)}
                          {r.alertAt && r.alertAt<=data.now?<strong style={{display:"block",color:"#ad430a"}}>Overstay</strong>:null}
                          {r.entered?<small style={{display:"block"}}>{duration(r,data.now)}</small>:null}</td>
                        <td>{stamp(r.time, data.zone)}</td>
                        <td>
                          {r.guard ?? "Manual"}
                          <span>{r.gate || "—"}</span>
                        </td>
                        <td>
                          <button
                            onClick={() => view(r.id)}
                            aria-label={"View " + r.name}
                          >
                            View
                            <ArrowUpRight />
                          </button>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
            {!rows.length && (
              <div className="vr-empty">
                <Users />
                <h2>No matching visitors</h2>Try a different date range or clear
                your filters.
              </div>
            )}
            <div className="vr-flex vr-foot">
              <span>
                {rows.length} visits · Page {current} of {pages}
              </span>
              <button
                aria-label="Previous page"
                disabled={current === 1}
                onClick={() => setPage(current - 1)}
              >
                <ChevronLeft />
              </button>
              <button
                aria-label="Next page"
                disabled={current >= pages}
                onClick={() => setPage(current + 1)}
              >
                <ChevronRight />
              </button>
            </div>
          </div>
          <p className="vr-help">
            Counts use the selected registration dates. A visit to several flats
            can appear in multiple status totals. No response means the request
            expired.
          </p>
          {chosen && <Detail refresh={()=>void load(dates)} row={chosen} data={data} close={() => view("")} />}
        </>
      )}
    </div>
  );
}
