import { LoaderCircle, LogOut } from "lucide-react";
import { Brand } from "./Icon";

type Props = { busy: boolean; onLogout: () => void };

export default function Dashboard({ busy, onLogout }: Props) {
  return (
    <div className="dashboard">
      <header>
        <Brand />
        <div className="divider" />
        <h1>Client Admin Dashboard</h1>
        <button type="button" disabled={busy} onClick={onLogout}>
          {busy ? <LoaderCircle className="spin" /> : <LogOut />}
          {busy ? "Signing out…" : "Sign out"}
        </button>
      </header>
      <main aria-label="Dashboard" />
    </div>
  );
}
