import { useState, useEffect, useRef } from "react";
import {
  CalendarDays,
  Plus,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Users,
  Clock,
  Check,
  X,
  CalendarCheck,
  Inbox,
} from "lucide-react";
import { request } from "./auth/api";
import "./amenities.css";
type Time = {
  facility: string;
  slot: number;
  start: string;
  end: string;
  fee: number;
};
type Slot = Time & {
  left: number;
  capacity: number;
  review: boolean;
  future: boolean;
};
type Booking = Time & {
  id: number;
  state: string;
  who: string;
  paid: boolean;
  cancel: boolean;
};
type Board = {
  day: string;
  today: string;
  zone: string;
  site: number;
  slots: Slot[];
  items: Booking[];
  names: string[];
};
const url = "/api/client/desk/amenities";
function move(day: string, n: number) {
  const d = new Date(day + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
function when(s: Time) {
  return s.start.slice(11) + " – " + s.end.slice(11);
}
function fee(s: Time) {
  return s.fee ? "₹" + s.fee : "Free";
}
function Dialog({
  close,
  title,
  children,
  busy,
}: {
  close: () => void;
  title: string;
  children: React.ReactNode;
  busy: boolean;
}) {
  const el = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = el.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={el}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <div className="amRow">
        <h2>{title}</h2>
        <button aria-label="Close" disabled={busy} onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export default function Amenities() {
  const [data, set] = useState<Board>(),
    [tab, select] = useState("Schedule"),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [adding, add] = useState(false),
    [filter, choose] = useState(""),
    [notice, tell] = useState("");
  const lock = useRef(false);
  const close = () => {
    add(false);
    fail("");
  };
  async function load(day = "", fields?: Record<string, string>) {
    if (lock.current) return;
    lock.current = true;
    wait(true);
    fail("");
    tell("");
    try {
      const next = (
        await request(
          url + (!fields && day ? "?day=" + day : ""),
          fields ? { site: String(data!.site), day, ...fields } : undefined,
        )
      ).data as Board;
      if (data && next.site !== data.site)
        throw Error("Community changed. Reload the page.");
      set(next);
      close();
      if (fields) {
        tell(
          fields.op === "publish" ? "Schedule published." : "Changes saved.",
        );
        if (fields.op === "publish") {
          select("Schedule");
          choose("");
        }
      }
    } catch (e) {
      fail(e instanceof Error ? e.message : "Update failed. Refresh to check.");
    } finally {
      wait(false);
      lock.current = false;
    }
  }
  useEffect(() => {
    void load();
  }, []);
  const day = data?.day ?? "";
  const daily = data?.items.filter((x) => x.start.startsWith(day)) ?? [];
  const pending =
    data?.items
      .filter((x) => x.state === "Pending")
      .sort((a, b) => a.start.localeCompare(b.start)) ?? [];
  const slots =
    data?.slots.filter((s) => !filter || s.facility === filter) ?? [];
  const items = (tab === "Requests" ? pending : daily).filter(
    (s) => !filter || s.facility === filter,
  );
  const tabs = [
    { name: "Schedule", icon: CalendarDays, count: data?.slots.length },
    { name: "Requests", icon: Inbox, count: pending.length },
    { name: "Bookings", icon: CalendarCheck, count: daily.length },
  ];
  function act(op: string, b: Booking) {
    if (
      op === "approve" ||
      window.confirm(
        (op === "reject" ? "Reject" : "Cancel") +
          " booking #" +
          b.id +
          " for " +
          b.who +
          "?",
      )
    )
      void load(day, { op, id: String(b.id) });
  }
  return (
    <div className="amDesk">
      <div className="amRow">
        <div>
          <h1>Amenities</h1>
          <p>Plan time slots and manage resident bookings.</p>
        </div>
        <div className="amFlex">
          <button disabled={busy} onClick={() => void load(day)}>
            <RefreshCw />
            Refresh
          </button>
          <button
            className="amGreen"
            disabled={!data || busy}
            onClick={() => {
              fail("");
              add(true);
            }}
          >
            <Plus />
            Add slots
          </button>
        </div>
      </div>
      {error && !adding && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {data && (
        <div className="amPanel">
          <div className="amTabs">
            {tabs.map(({ name, icon: Icon, count }) => (
              <button
                key={name}
                aria-pressed={tab === name}
                onClick={() => {
                  select(name);
                  choose("");
                  tell("");
                }}
              >
                <Icon />
                {name}
                <b>{count}</b>
              </button>
            ))}
          </div>
          <div className="amRow amTools">
            {tab === "Requests" ? (
              <strong>Waiting for approval · All dates</strong>
            ) : (
              <div className="amFlex">
                <button
                  aria-label="Previous day"
                  disabled={busy}
                  onClick={() => void load(move(day, -1))}
                >
                  <ChevronLeft />
                </button>
                <input
                  aria-label="Schedule date"
                  type="date"
                  value={day}
                  disabled={busy}
                  onChange={(e) => {
                    if (e.target.value) void load(e.target.value);
                  }}
                />
                <button
                  aria-label="Next day"
                  disabled={busy}
                  onClick={() => void load(move(day, 1))}
                >
                  <ChevronRight />
                </button>
                <button onClick={() => void load(data.today)} disabled={busy}>
                  Today
                </button>
              </div>
            )}
            <select
              aria-label="Facility filter"
              value={filter}
              onChange={(e) => choose(e.target.value)}
            >
              <option value="">All facilities</option>
              {data.names.map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </div>
          {tab === "Schedule"
            ? slots.map((s) => (
                <div className="amSlot" key={s.slot}>
                  <div>
                    <h2>{s.facility}</h2>
                    <p className="amFlex">
                      <Clock />
                      {when(s)} · {fee(s)}
                    </p>
                  </div>
                  <div>
                    <strong className="amFlex">
                      <Users />
                      {s.left} of {s.capacity} left
                    </strong>
                    <progress value={s.capacity - s.left} max={s.capacity} />
                  </div>
                  <div>
                    <b
                      className="amPill"
                      data-state={
                        !s.future ? "Ended" : !s.left ? "Full" : "Open"
                      }
                    >
                      {!s.future
                        ? "Booking closed"
                        : !s.left
                          ? "Full"
                          : "Available"}
                    </b>
                    <p>
                      {s.review ? "Admin approval" : "Instant confirmation"}
                    </p>
                  </div>
                  <div className="amFlex">
                    <button
                      onClick={() => {
                        select("Bookings");
                        choose(s.facility);
                      }}
                    >
                      Bookings
                    </button>
                    {s.future && s.left === s.capacity && (
                      <button
                        disabled={busy}
                        onClick={() => {
                          if (
                            window.confirm(
                              "Remove " +
                                s.facility +
                                " at " +
                                when(s) +
                                " on " +
                                day +
                                "?",
                            )
                          )
                            void load(day, {
                              op: "remove",
                              slot: String(s.slot),
                            });
                        }}
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              ))
            : items.map((b) => (
                <div className="amSlot" key={b.id}>
                  <div>
                    <h2>{b.facility}</h2>
                    <p>
                      {b.start.slice(0, 10)} · {when(b)}
                    </p>
                  </div>
                  <div>
                    <strong>{b.who}</strong>
                    <p>Booking #{b.id}</p>
                  </div>
                  <div>
                    <b className="amPill" data-state={b.state}>
                      {b.state}
                    </b>
                    <p>
                      {fee(b)}
                      {b.fee > 0 &&
                        (b.paid
                          ? " · Received"
                          : b.cancel || b.state === "Confirmed"
                            ? " · Pay at venue"
                            : " · Not collected")}
                    </p>
                  </div>
                  <div className="amFlex">
                    {b.state === "Pending" ? (
                      <>
                        <button
                          className="amGreen"
                          disabled={busy}
                          onClick={() => act("approve", b)}
                        >
                          <Check />
                          Approve
                        </button>
                        <button
                          disabled={busy}
                          onClick={() => act("reject", b)}
                        >
                          Reject
                        </button>
                      </>
                    ) : (
                      b.cancel && (
                        <button
                          disabled={busy}
                          onClick={() => act("cancel", b)}
                        >
                          Cancel booking
                        </button>
                      )
                    )}
                  </div>
                </div>
              ))}
          {!(tab === "Schedule" ? slots : items).length && (
            <div className="amEmpty">
              <CalendarDays />
              <h2>
                {tab === "Requests"
                  ? "No pending requests"
                  : tab === "Schedule"
                    ? "No slots on this date"
                    : "No bookings on this date"}
              </h2>
              {filter ? (
                <button onClick={() => choose("")}>Clear filter</button>
              ) : (
                tab === "Schedule" && (
                  <p>
                    Choose another date or use Add slots to publish a schedule.
                  </p>
                )
              )}
            </div>
          )}
          <p className="amFoot">
            Times in {data.zone} · One booking per flat per slot. Pending
            requests reserve a place.
          </p>
        </div>
      )}
      {adding && data && (
        <Dialog title="Add slots" close={close} busy={busy}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const fields = Object.fromEntries(
                new FormData(e.currentTarget),
              ) as Record<string, string>;
              void load(fields.day, { op: "publish", ...fields });
            }}
          >
            <label>
              Facility name
              <input
                name="facility"
                required
                list="amNames"
                maxLength={64}
                placeholder="e.g. Swimming pool"
              />
              <datalist id="amNames">
                {data.names.map((n) => (
                  <option key={n} value={n} />
                ))}
              </datalist>
            </label>
            <div className="amPair">
              <label>
                First date
                <input
                  name="day"
                  type="date"
                  required
                  min={data.today}
                  defaultValue={day < data.today ? data.today : day}
                />
              </label>
              <label>
                Number of days
                <input
                  name="days"
                  type="number"
                  required
                  min="1"
                  max="30"
                  defaultValue="1"
                />
              </label>
              <label>
                Starts
                <input name="start" type="time" required defaultValue="17:00" />
              </label>
              <label>
                Ends
                <input name="end" type="time" required defaultValue="18:00" />
              </label>
              <label>
                Flats per slot
                <input
                  name="capacity"
                  type="number"
                  required
                  min="1"
                  max="500"
                  defaultValue="1"
                />
              </label>
              <label>
                Fee per flat (₹)
                <input
                  name="fee"
                  type="number"
                  min="0"
                  max="100000"
                  required
                  defaultValue="0"
                />
              </label>
            </div>
            <label>
              Confirmation
              <select name="review">
                <option value="0">Instant confirmation</option>
                <option value="1">Admin approval required</option>
              </select>
            </label>
            <p>
              One slot each day in {data.zone}. Use 1 flat for exclusive use.
              Set ₹0 for free access. Guards record payment at check-in.
            </p>
            {error && <p role="alert">{error}</p>}
            <button disabled={busy} className="amGreen">
              {busy ? "Publishing…" : "Publish slots"}
            </button>
          </form>
        </Dialog>
      )}
    </div>
  );
}
