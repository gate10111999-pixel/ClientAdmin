import { useEffect, useState, useRef } from "react";
import { LoaderCircle } from "lucide-react";
import Dashboard from "../Dashboard";
import Login from "./Login";
import { profile, logout, ApiError, type Admin } from "./api";
import "./login.css";

export default function Session() {
  const [user, setUser] = useState<Admin | null>(null);
  const [checking, setChecking] = useState(true);
  const [notice, setNotice] = useState("");
  const [isLeaving, setLeaving] = useState(false);
  const [locked, setLocked] = useState(false);
  const version = useRef(0);
  const channel = useRef<BroadcastChannel | null>(null);
  function clear(message = "") {
    version.current++;
    setUser(null);
    setChecking(false);
    setLocked(false);
    setNotice(message);
  }
  useEffect(() => {
    const sync =
      typeof BroadcastChannel === "undefined"
        ? null
        : new BroadcastChannel("mygateguard-client-admin-session");
    channel.current = sync;
    if (sync)
      sync.onmessage = () =>
        clear("The session changed in another tab. Sign in again.");
    return () => sync?.close();
  }, []);
  useEffect(() => {
    async function verify() {
      if (document.hidden && user) return;
      const id = ++version.current;
      try {
        const current = await profile();
        if (id !== version.current) return;
        if (user && user.id !== current.id) {
          clear("Session changed. Please sign in again.");
          return;
        }
        setUser(current);
        setLocked(false);
        setNotice("");
      } catch (e) {
        if (id !== version.current) return;
        if (e instanceof ApiError && e.status === 401)
          clear(user ? "Your session expired. Sign in again." : "");
        else if (e instanceof ApiError && e.status === 403) clear(e.message);
        else {
          setLocked(!!user);
          setNotice((e as Error).message);
        }
      } finally {
        if (id === version.current) setChecking(false);
      }
    }
    if (!user) {
      if (checking) void verify();
      return () => {
        version.current++;
      };
    }
    if (isLeaving || locked) return;
    // Recheck after activity, without keeping an idle server session alive.
    let lastCheck = Date.now();
    const onActivity = () => {
      if (Date.now() - lastCheck >= 60000) {
        lastCheck = Date.now();
        void verify();
      }
    };
    window.addEventListener("pointerdown", onActivity);
    window.addEventListener("keydown", onActivity);
    const onShow = () => {
      if (!document.hidden) void verify();
    };
    document.addEventListener("visibilitychange", onShow);
    window.addEventListener("pageshow", onShow);
    return () => {
      version.current++;
      window.removeEventListener("pointerdown", onActivity);
      window.removeEventListener("keydown", onActivity);
      document.removeEventListener("visibilitychange", onShow);
      window.removeEventListener("pageshow", onShow);
    };
  }, [user, checking, isLeaving, locked]);
  async function signOut() {
    if (isLeaving) return;
    version.current++;
    setLeaving(true);
    try {
      await logout();
      channel.current?.postMessage("logout");
      clear();
    } catch {
      setLocked(true);
      setNotice(
        "Sign out could not be confirmed. Reconnect and retry sign out.",
      );
    } finally {
      setLeaving(false);
    }
  }
  if (checking)
    return (
      <div className="session-screen" role="status">
        <LoaderCircle className="spin" />
        Checking your session…
      </div>
    );
  if (!user)
    return (
      <Login
        notice={notice}
        onSignedIn={(admin) => {
          channel.current?.postMessage("changed");
          version.current++;
          setUser(admin);
          setNotice("");
        }}
      />
    );
  if (locked)
    return (
      <div className="session-screen" role="alert">
        {notice}
        <button disabled={isLeaving} onClick={() => location.reload()}>
          Check session
        </button>
        <button disabled={isLeaving} onClick={signOut}>
          Retry sign out
        </button>
      </div>
    );
  return <Dashboard admin={user} key={user.email} onLogout={signOut} busy={isLeaving} />;
}
