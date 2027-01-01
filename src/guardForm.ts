const trades=['Electrician','Plumber','Carpenter','AC technician','Internet technician','Lift maintenance','Generator repair','Water tank cleaning','Other'];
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
type Movement = {
  auto: boolean;
  checkout: boolean;
  notify: boolean;
  minutes: number;
  admin: boolean;
};
const defaultMovement: Movement = {
  auto: false,
  checkout: true,
  notify: true,
  minutes: 0,
  admin: false,
};
type Draft = {
  guards?:{id:number;name:string}[];
  site: number;
  revision: number;
  settings: {
    checkIn: boolean;
    types: Record<
      Kind,
      { enabled: boolean; reasons?:string[]; trades?:string[]; servicePass?:boolean; commonArea?:boolean; supervisor?:number; cabPass?: boolean; parcel?: string; movement?: Movement; fields: Record<Key, Mode> }
    >;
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
    const label=(k:Key)=>current==="cab"?({name:"Driver name",photo:"Driver photo",phone:"Driver mobile"} as Partial<Record<Key,string>>)[k]??fields[k]:fields[k];
    const move = row.movement ?? defaultMovement;
    const dirty = JSON.stringify(initial) !== JSON.stringify(draft);
    const saved = !dirty && !!message;
    const failed = dirty && !!message;
    const selected = keys.filter((k) => f[k] !== "hidden");
    const all = Object.keys(types) as Kind[];
    const required = (current==="cab"||current==="service"||current==="other"?2:0) + selected.filter((k) => f[k] === "required").length + 1;
    const toggle = (id: string, on: boolean) =>
      `<input class="vfSwitch" id="${id}" type="checkbox" role="switch" ${on ? "checked" : ""}>`;
    const paths = {
      guest:
        "M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2",
      delivery: "M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10M8 4.5l9 5",
      cab: "M3 17v-5l3-7h12l3 7v5H3zM3 12h18M6 15h1m10 0h1M5 17v3m14-3v3",
      service:
        "M21 7a6 6 0 0 1-8 7L6 21a2.1 2.1 0 0 1-3-3l7-7a6 6 0 0 1 7-8l-4 4 4 4z",
      dailyStaff:
        "M13 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M2 20v-1a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v1M17 5a4 4 0 0 1 0 7m1 3q4 1 4 5",
      other: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
      shield: "M12 2l9 4v6q-1 6-9 10-8-4-9-10V6zM8 12l3 3 5-6",
      eye: "M2 12Q12-4 22 12 12 28 2 12zM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
      form: "M4 3h16v18H4zM8 8h8M8 12h8M8 16h4",
      flow: "M3 7h18l-4-4m4 4-4 4M21 17H3l4-4m-4 4 4 4",
      check: "M4 12l5 5L20 6",
    };
    const icon = (k: keyof typeof paths) =>
      `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[k]}"/></svg>`;
    const choices = [0, 15, 30, 60, 120, 240, 480, 720, 1440];
    if (!choices.includes(move.minutes)) choices.push(move.minutes);
    const modes: Mode[] = ["hidden", "optional", "required"];
    host.innerHTML = `<div class="vfSetup">
      <div class="vfTitle"><div><h1>Guard setup</h1><p>Set duty requirements and choose how guards record visitors.</p></div>
      <button id="preview" type="button" ${busy ? "disabled" : ""}>${icon("eye")} Guard app preview</button></div>
      <fieldset ${busy ? "disabled" : ""}>
      <label class="vfBox vfDuty">${icon("shield")}<div><strong>Require guard check-in</strong>
      <p>${checkIn ? "Guards must check in for an active shift before recording visitors." : "Guards can record visitors at assigned gates without a shift or check-in."}</p></div>
      <b>${checkIn ? "On" : "Off"}</b>${toggle("duty", checkIn)}</label>
      <div class="vfCaption"><strong>Visitor types</strong><span>${all.filter((k) => rows[k].enabled).length} of 6 enabled</span></div>
      <div class="vfTypes" role="group" aria-label="Select a visitor type to edit">
      ${all.map((k) => `<button type="button" id="tab-${k}" aria-pressed="${k === current}">${icon(k)}<div>${types[k]}<small class="${rows[k].enabled ? "vfOn" : ""}">${rows[k].enabled ? "On" : "Off"}</small></div></button>`).join("")}</div>
      <div class="vfBox vfBody">
      <label class="vfBar"><strong>${types[current]} entry</strong><b>${row.enabled ? "Enabled" : "Disabled"}</b>${toggle("enabled", row.enabled)}</label>
      ${
        current==="dailyStaff" ? `<p class="vfDisabled">Use Daily staff in People &amp; access to verify photos, set working hours and assign flats. Each assigned resident must approve access. Disabling stops new check-ins but allows check-out.</p>` : row.enabled
          ? `<div class="vfGrid">
      <div class="vfColumn"><h3>${icon("form")}Visitor details</h3>
      <p>Required fields must be filled in. Optional fields can be skipped. Hidden fields stay off the form.</p>
      ${current==="other"?`<section class="vfReasons">
        <strong>Visit categories</strong>
        <p>Guards select a category and enter a reason. The resident reviews both before approving entry.</p>
        <div id="reasonList"></div>
        <div class="vfAdd"><input id="reasonInput" aria-label="New category" placeholder="e.g. Home tutor" maxlength="40">
        <button type="button" id="addReason">Add category</button></div>
        <small id="reasonInfo" role="status"></small>
      </section>`:""}
      ${keys
        .map(
          (
            k,
          ) => `<div class="vfLine"><strong id="label-${k}">${label(k)}</strong><div class="vfModes" role="group" aria-labelledby="label-${k}">
      ${modes.map((m) => `<button type="button" id="f-${k}-${m}" aria-pressed="${f[k] === m}" ${(k === "plate" && f.vehicle === "hidden") || (current==="service" && row.servicePass && (k==="name"||k==="phone") && m!=="required") || (current==="cab" && row.cabPass && (k==="plate"||k==="vehicle") && m!=="required") ? "disabled" : ""}>${m[0].toUpperCase() + m.slice(1)}</button>`).join("")}</div></div>`,
        )
        .join("")}
      <p class="vfHint">${current==="service"?"Personal visits need a flat and host. Common-area visits go to the admin or assigned supervisor.":"Flat and host are always required."} ${f.vehicle === "hidden" ? "Show vehicle type to enable vehicle number." : "Requiring a vehicle number also requires the vehicle type."}</p></div>
      <div class="vfColumn"><h3>${icon("flow")}Entry and exit</h3>
      <p>Settings apply to new visits. Disabling admin check-out also affects open visits.</p>
      ${current==="service"?`
      <section style="padding-block:14px"><strong>Allowed services</strong><p>Choose at least one. This list applies to guard entries and resident passes.</p>
      <div style="display:flex;flex-wrap:wrap;gap:8px">${trades.map((name,i)=>`<button type="button" style="padding:8px 12px;border-radius:10px;background:${(row.trades??trades).includes(name)?"#dcf6ee":"#f5f6f7"};color:#10453d;border:1px solid #cbded9" id="trade-${i}" aria-pressed="${(row.trades??trades).includes(name)}">${(row.trades??trades).includes(name)?"✓ ":""}${name}</button>`).join("")}</div></section>
      <label class="vfLine"><div><strong>Personal service passes</strong><p>Residents can issue a single-use QR or PIN. Provider name and mobile become required.</p></div>${toggle("servicePass",!!row.servicePass)}</label>
      <label class="vfLine"><div><strong>Apartment maintenance</strong><p>Allow work in shared areas. These requests appear under Visitors and never go to residents.</p></div>${toggle("commonArea",!!row.commonArea)}</label>
      ${row.commonArea?`<label class="vfLine"><div><strong>Additional approver</strong><p>Only at their assigned gate. A supervisor cannot approve their own request.</p></div><select id="super" style="max-width:48%"><option value="0">Admin only</option></select></label>`:""}`:""}
      ${current==="cab"?`<label class="vfLine"><div><strong>Cab pre-approval</strong><p>Residents can issue a single-use QR or PIN for a pickup or drop. Guards must match the vehicle number. Turning this on makes vehicle type and number required.</p></div>${toggle("cabPass",!!row.cabPass)}</label>`:""}
      ${current==="delivery"?`<label class="vfLine"><div><strong>Leave at gate</strong><p>Allow parcel storage without courier entry. Choose a parcel photo rule. Collection requires the requesting resident’s code.</p></div>
      <select id="parcel">${[["off","Disabled"],["hidden","No photo"],["optional","Optional photo"],["required","Require photo"]].map(([key,title])=>`<option value="${key}" ${(row.parcel??"off")===key?"selected":""}>${title}</option>`).join("")}</select></label>`:""}
      <label class="vfLine"><div><strong>Entry confirmation</strong><p>${move.auto ? "First approval records entry, even if the visitor stays outside." : "The guard confirms arrival at the original gate before approval expires."}</p></div>
      <select id="entry"><option value="manual">Guard confirms</option><option value="auto" ${move.auto ? "selected" : ""}>Automatic</option></select></label>
      <label class="vfLine"><div><strong>Track check-out</strong><p>${move.checkout ? "Keep visitors on the Inside list until they leave." : "Record entry only. Skip the Inside list."}</p></div>${toggle("checkout", move.checkout)}</label>
      ${
        move.checkout
          ? `<label class="vfLine"><div><strong>Notify residents on exit</strong><p>Send a notification when the visitor checks out.</p></div>${toggle("notify", move.notify)}</label>
      <label class="vfLine"><div><strong>Allow admin check-out</strong><p>Admins must give a reason to close a visit.</p></div>${toggle("admin", move.admin)}</label>
      <label class="vfLine"><div><strong>Flag overstays after</strong><p>Highlight long visits in the guard app and visitor register.</p></div>
      <select id="minutes">${choices.map((n) => `<option value="${n}" ${n === move.minutes ? "selected" : ""}>${n === 0 ? "Off" : n % 60 ? n + " minutes" : n === 60 ? "1 hour" : n / 60 + " hours"}</option>`).join("")}</select></label>`
          : ""
      }
      </div></div>`
          : `<p class="vfDisabled">Guards won’t see this type in New entry. Turn it on to edit its saved settings.</p>`
      }
      </div>
      <div class="vfActions ${saved ? "vfSaved" : failed ? "vfFailed" : ""}">
        <div class="vfResult" role="${failed ? "alert" : "status"}" aria-atomic="true">
          ${message ? `<div class="vfBadge" aria-hidden="true">${saved ? icon("check") : "!"}</div>
          <div><strong>${saved ? "Guard settings saved" : "Couldn’t save guard settings"}</strong>
          <p id="vfNext"></p></div>` : busy ? "Saving guard settings…" : dirty ? "Unsaved changes" : "Saved settings apply when guards refresh."}
        </div>
        <button type="button" id="reset" ${saved ? "hidden" : ""} ${dirty ? "" : "disabled"}>Discard edits</button>
        <button type="button" id="save" ${dirty || saved ? "" : "disabled"}>${saved ? "Got it" : busy ? "Saving…" : failed ? "Try again" : icon("check")+"Save settings"}</button>
      </div>
      </fieldset>
      <dialog aria-labelledby="vfPreviewName"><h3 id="vfPreviewName">${icon(current)}${types[current]} entry</h3>
      ${
        current==="dailyStaff" ? "<p>Identify by staff ID, mobile or QR. Match the photo, then select approved flats.</p>" : row.enabled
          ? `<p>Guard app preview · ${required} required · ${selected.filter(k=>f[k]==="optional").length} optional</p>
      ${selected.map((k) => `<div class="vfLine">${label(k)}<b>${f[k] === "required" ? "Required" : "Optional"}</b></div>`).join("")}
      <div class="vfLine">${current==="service"&&row.commonArea?"Flat / host or common area":"Flat / host"}<b>Required</b></div>
      ${current==="other"?'<div class="vfLine">Category and reason<b>Required</b></div>':""}
      ${current==="service"?'<div class="vfLine">Trade and purpose<b>Required</b></div>':""}
      ${current==="cab"?'<div class="vfLine">Cab company &amp; trip<b>Required</b></div>':""}
      ${current==="delivery"?'<div class="vfLine">Delivery company<b>Defaults to Other</b></div>':""}`
          : "<p>Hidden from New entry</p>"
      }
      <button id="closePreview" type="button">Close preview</button></dialog>
      </div>`;
    if (message) host.querySelector("#vfNext")!.textContent = message;
    const el = (id: string) => host.querySelector<HTMLElement>("#" + id)!;
    const preview = host.querySelector("dialog")!;
    el("preview").onclick = () => preview.showModal();
    el("closePreview").onclick = () => preview.close();
    function changed(id: string) {
      message = "";
      render(id);
    }
    if(row.enabled && current==="other"){
      const list=row.reasons??["Interview","Property viewing","Document collection","Personal errand"];
      const input=el("reasonInput") as HTMLInputElement;
      const info=el("reasonInfo");
      info.textContent=list.length+" of 12 categories · Keep at least one. Save settings to apply.";
      list.forEach((name,i)=>{
        const chip=document.createElement("button");
        chip.type="button";
        chip.disabled=list.length===1;
        chip.setAttribute("aria-label","Remove "+name);
        chip.textContent=name+(chip.disabled?"":"  ×");
        chip.onclick=()=>{
          row.reasons=list.filter((_,j)=>j!==i);
          changed("reasonInput");
        };
        el("reasonList").append(chip);
      });
      const add=()=>{
        const name=input.value.trim().replace(/ +/g," ");
        const error=list.length>=12?"Remove a category before adding another."
          : !/^[\p{L}\p{N}][\p{L}\p{M}\p{N} &()./'-]{0,39}$/u.test(name)?"Start with a letter or number. Use up to 40 characters."
          : list.some(x=>x.toLowerCase()===name.toLowerCase())?"This category already exists.":"";
        if(error){info.textContent=error;input.focus();return;}
        row.reasons=[...list,name];
        changed("reasonInput");
      };
      el("addReason").onclick=add;
      input.onkeydown=e=>{if(e.key==="Enter"&&!e.isComposing){e.preventDefault();add();}};
    }
    if(row.enabled&&current==="service"){
      trades.forEach((name,i)=>{
        const choices=row.trades??trades;
        const button=el("trade-"+i) as HTMLButtonElement;
        button.disabled=choices.length===1&&choices[0]===name;
        button.onclick=()=>{
          row.trades=choices.includes(name)?choices.filter(t=>t!==name):[...choices,name];
          changed("trade-"+i);
        };
      });
      for(const k of ["servicePass","commonArea"] as const)el(k).onchange=()=>{
        row[k]=!row[k];
        if(row.servicePass)f.name=f.phone="required";
        if(!row.commonArea)row.supervisor=0;
        changed(k);
      };
      if(row.commonArea){
        const list=el("super") as HTMLSelectElement;
        for(const g of draft.guards??[])list.add(new Option(g.name+" · #"+g.id,String(g.id)));
        if(row.supervisor&&!draft.guards?.some(g=>g.id===row.supervisor))list.add(new Option("Inactive · remove",String(row.supervisor)));
        list.value=String(row.supervisor??0);
        list.onchange=()=>{row.supervisor=Number(list.value);changed("super")};
      }
    }
    if(row.enabled&&current==="cab")el("cabPass").onchange=()=>{
      row.cabPass=!row.cabPass;
      if(row.cabPass){f.plate="required";f.vehicle="required";}
      changed("cabPass");
    };
    if(row.enabled&&current==="delivery")el("parcel").onchange=e=>{
      row.parcel=(e.target as HTMLSelectElement).value;
      changed("parcel");
    };
    if (row.enabled && current!=="dailyStaff") {
      for (const k of ["checkout", "notify", "admin"] as const) {
        if (el(k))
          el(k).onchange = () => {
            row.movement = { ...move, [k]: !move[k] };
            changed(k);
          };
      }
      el("entry").onchange = (e) => {
        row.movement = {
          ...move,
          auto: (e.target as HTMLSelectElement).value === "auto",
        };
        changed("entry");
      };
      if (move.checkout)
        el("minutes").onchange = (e) => {
          row.movement = {
            ...move,
            minutes: Number((e.target as HTMLSelectElement).value),
          };
          changed("minutes");
        };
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
    if (row.enabled && current!=="dailyStaff")
      for (const k of keys)
        for (const m of modes)
          el("f-" + k + "-" + m).onclick = () => {
            f[k] = m;
            if (k === "plate" && f.plate === "required") f.vehicle = "required";
            if (f.vehicle === "hidden") f.plate = "hidden";
            else if (f.vehicle === "optional" && f.plate === "required")
              f.plate = "optional";
            changed("f-" + k + "-" + m);
          };
    el("reset").onclick = () => {
      draft = structuredClone(initial);
      changed("enabled");
    };
    el("save").onclick = async () => {
      if (busy) return;
      if (saved) {
        message = "";
        render();
        return;
      }
      const pending=host.querySelector<HTMLInputElement>("#reasonInput");
      if(pending?.value.trim()){
        el("reasonInfo").textContent="Add the category or clear its name before saving.";
        pending.focus();
        return;
      }
      if (!dirty) return;
      if (
        initial.settings.checkIn &&
        !draft.settings.checkIn &&
        !window.confirm(
          "Allow active guards to record visits at assigned gates without a scheduled shift or check-in?",
        )
      )
        return;
      message = "";
      busy = true;
      render();
      try {
        initial = await save(structuredClone(draft));
        draft = structuredClone(initial);
        message = "Ask guards to refresh the dashboard in the Guard app to load the new settings.";
      } catch (e) {
        message = e instanceof Error && e.message ? e.message : "Your edits are still here. Check your connection and try again.";
      } finally {
        busy = false;
        const reveal = host.isConnected && !host.querySelector("dialog[open]");
        render();
        if (reveal) {
          const result = host.querySelector<HTMLElement>(".vfResult")!;
          result.tabIndex = -1;
          result.focus({ preventScroll: true });
          host.querySelector(".vfActions")!.scrollIntoView({ block: "nearest" });
        }
      }
    };
    if (focus) el(focus)?.focus({ preventScroll: true });
  }
  render();
}
