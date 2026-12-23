import { useState } from "react";

export function loginName(clientId?: number, local?: string) {
  if (!clientId || !Number.isSafeInteger(Number(clientId) + 10000) || !local?.trim()) return "";
  return String(Number(clientId) + 10000) + "-" + local.trim().toLowerCase();
}

export default function GuardFields({ username, clientId }: { username?: string; clientId?: number }) {
  const [local, setLocal] = useState(username ?? "");
  return (
    <>
      <label>
        Guard username · enter only the name
        <input name="username" value={local} onChange={e => setLocal(e.target.value)} placeholder="ravi245"
          autoComplete="off" autoCapitalize="none" spellCheck={false}
          minLength={4} maxLength={32} required
          pattern="[A-Za-z0-9][A-Za-z0-9._\-]{3,31}"
          title="Start with a letter or number. Use 4–32 English letters, digits, dots, underscores or hyphens." />
      </label>
      <div style={{background:"#e6f7ef",padding:"12px 16px",borderRadius:14,color:"#07543d"}}>
        <span>Full username for the Security app</span>
        <strong aria-live="polite" style={{display:"block",fontSize:21,overflowWrap:"anywhere"}}>
          {loginName(clientId, local) || loginName(clientId, "ramesh") || "Select a community"}
        </strong>
        {!local.trim() && <small>Example only · Enter 4–32 characters above.</small>}
      </div>
      <label>
        Set password
        <input name="password" type="password" required autoComplete="new-password"
          minLength={12} maxLength={72} placeholder="At least 12 characters" />
      </label>
      <label>
        Confirm password
        <input name="password_confirmation" type="password" required autoComplete="new-password" />
      </label>
      <p>Give both details privately to this guard. You can reset the password later.</p>
    </>
  );
}
