const types = {
  guest: "Guest",
  delivery: "Delivery",
  cab: "Cab",
  service: "Service provider",
  dailyStaff: "Daily staff",
  other: "Others",
};
const fields = {
  photo: "Visitor photo",
  phone: "Mobile number",
  name: "Visitor name",
  people: "Number of people",
  vehicle: "Vehicle type",
  plate: "Vehicle number",
};
type Kind = keyof typeof types;
type Key = keyof typeof fields;
type Mode = "hidden" | "optional" | "required";
type Movement = {auto:boolean;checkout:boolean;notify:boolean;minutes:number;admin:boolean};
const defaultMovement:Movement={auto:false,checkout:true,notify:true,minutes:0,admin:false};
type Draft = {
  site: number;
  revision: number;
  settings: {
    checkIn: boolean;
    types: Record<Kind, { enabled: boolean; movement?:Movement; fields: Record<Key, Mode> }>;
  };
};
export function mountSetup(
  host: HTMLElement,
  initial: Draft,
  save: (d: Draft) => Promise<Draft>,
) {
  let draft = structuredClone(initial),
    current: Kind = "guest",
    message = "",
    busy = false;
  const keys = Object.keys(fields) as Key[];
  function render(focus = "") {
    const { checkIn, types: rows } = draft.settings;
    const row = rows[current],
      f = row.fields;
    const move=row.movement??defaultMovement;
    const dirty = JSON.stringify(initial) !== JSON.stringify(draft);
    const selected = keys.filter((k) => f[k] !== "hidden");
    host.innerHTML = `<section class="mggForm">
 <small>PEOPLE &amp; ACCESS</small><h1>Guard setup</h1>
 <p>Choose what guards collect for this community. Saved changes apply on refresh.</p>
 <fieldset ${busy ? "disabled" : ""}><label class="gfTop"><span><strong>Guard duty check-in</strong><br>${checkIn ? "An active checked-in shift is required for visitor entry." : "Guards can record visits at assigned gates without a shift or attendance record."}</span><input type="checkbox" role="switch" id="duty" ${checkIn ? "checked" : ""}></label>
 <div class="gfGrid"><article><h3>Visitor types</h3><p>Select a type to edit its form.</p>
 ${(Object.keys(types) as Kind[]).map((k) => `<button id="tab-${k}" type="button" aria-pressed="${k === current}">${types[k]} <b>${rows[k].enabled ? "On" : "Off"}</b></button>`).join("")}</article>
 <article><label class="gfTop"><strong>${types[current]} entry</strong><input role="switch" id="enabled" type="checkbox" ${row.enabled ? "checked" : ""}></label>
 ${
   row.enabled
     ? `<p>Hidden fields are skipped. Required fields must be completed.</p>
 ${keys.map((k) => `<label class="gfLine">${fields[k]}<select id="f-${k}" ${k === "plate" && f.vehicle === "hidden" ? "disabled" : ""}>${["hidden", "optional", "required"].map((m) => `<option value="${m}" ${f[k] === m ? "selected" : ""}>${m[0].toUpperCase() + m.slice(1)}</option>`).join("")}</select></label>`).join("")}
 <p>Vehicle number depends on vehicle type. A required number makes both required. Flat and host routing stay enabled.</p>
 <h3>Entry and exit</h3>
 <p>Applies to new visits. Existing visits keep their original settings. Switching off admin check-out also revokes it for open visits.</p>
 <label class="gfLine">Entry confirmation<select id="entry"><option value="manual">Guard confirms</option><option value="auto" ${move.auto?'selected':''}>Automatic</option></select></label>
 <p>${move.auto?'The first approval counts as entry, even if the visitor stays outside.':'Confirm physical entry at the original gate before the request deadline.'}</p>
 <label class="gfLine">Track check-out<input id="checkout" type="checkbox" role="switch" ${move.checkout?'checked':''}></label>
 ${move.checkout?`<label class="gfLine">Notify residents on exit<input type="checkbox" role="switch" id="notify" ${move.notify?'checked':''}></label>
 <label class="gfLine">Allow admin check-out<input type="checkbox" role="switch" id="admin" ${move.admin?'checked':''}></label>
 <label class="gfLine">Overstay after<select id="minutes">${[0,15,30,60,120,240,480,720,1440].map(n=>`<option value="${n}" ${n===move.minutes?'selected':''}>${n?n+' min':'Off'}</option>`).join('')}</select></label>
 <p>Overstays are highlighted in the guard list and visitor register.</p>`:'<p>Entry time only. Visitors will not appear in the Inside list.</p>'}`
     : "<p>This type will be hidden. Your field choices are retained.</p>"
 }
 </article><article class="gfPreview"><small>GUARD APP PREVIEW</small><h3>${types[current]}</h3>
 ${row.enabled ? selected.map((k) => `<div>${fields[k]} ${f[k] === "required" ? "<em>*</em>" : ""}</div>`).join("") + "<div>Flat / host <em>*</em></div><p>* Required for entry</p>" : "Hidden from New entry"}</article></div>
 <footer><span role="status"></span><button id="reset" ${dirty ? "" : "disabled"}>Discard edits</button><button id="save" ${dirty ? "" : "disabled"}>${busy ? "Saving…" : "Save settings"}</button></footer></fieldset></section>`;
    host.querySelector("[role=status]")!.textContent =
      message || (dirty ? "Unsaved changes" : "Settings loaded");
    const el = (id: string) => host.querySelector<HTMLElement>("#" + id)!;
    function changed(id: string) {
      message = "";
      render(id);
    }
    if(row.enabled){
      for(const k of ['checkout','notify','admin'] as const){
        if(el(k))el(k).onchange=()=>{row.movement={...move,[k]:!move[k]};changed(k)};
      }
      el('entry').onchange=e=>{row.movement={...move,auto:(e.target as HTMLSelectElement).value==='auto'};changed('entry')};
      if(move.checkout)el('minutes').onchange=e=>{row.movement={...move,minutes:Number((e.target as HTMLSelectElement).value)};changed('minutes')};
    }
    el("duty").onchange = () => {
      draft.settings.checkIn = !checkIn;
      changed("duty");
    };
    el("enabled").onchange = () => {
      row.enabled = !row.enabled;
      changed("enabled");
    };
    for (const k of Object.keys(types) as Kind[])
      el("tab-" + k).onclick = () => {
        current = k;
        render("tab-" + k);
      };
    if (row.enabled)
      for (const k of keys)
        el("f-" + k).onchange = (e) => {
          f[k] = (e.target as HTMLSelectElement).value as Mode;
          if (k === "plate" && f.plate === "required") f.vehicle = "required";
          if (f.vehicle === "hidden") f.plate = "hidden";
          else if (f.vehicle === "optional" && f.plate === "required")
            f.plate = "optional";
          changed("f-" + k);
        };
    el("reset").onclick = () => {
      draft = structuredClone(initial);
      changed("enabled");
    };
    el("save").onclick = async () => {
      if (busy) return;
      if (initial.settings.checkIn && !draft.settings.checkIn &&
          !window.confirm("Allow active guards to record visits at assigned gates without a scheduled shift or check-in?")) return;
      busy = true;
      render();
      try {
        initial = await save(structuredClone(draft));
        draft = structuredClone(initial);
        message = "Settings saved · Refresh the guard dashboard";
      } catch (e) {
        message = e instanceof Error ? e.message : "Could not save draft";
      } finally {
        busy = false;
        render();
      }
    };
    if (focus) el(focus).focus({ preventScroll: true });
  }
  render();
}
