import { useRef, useState, type FormEvent } from "react";
import {
  ArrowRight,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  ShieldCheck,
  LoaderCircle,
  CircleAlert,
  X,
  KeyRound,
} from "lucide-react";
import { login, type Admin } from "./api";
import { Brand } from "../Icon";

export default function Login({
  onSignedIn,
  notice,
}: {
  onSignedIn: (user: Admin) => void;
  notice: string;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [activating, setActivating] = useState(false);
  const [code, setCode] = useState("");
  const [replacement, setReplacement] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(notice);
  const [issues, setIssues] = useState({ email: "", password: "" });
  const help = useRef<HTMLDialogElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passRef = useRef<HTMLInputElement>(null);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const errors = {
      email: email.trim()
        ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
          ? ""
          : "Enter a valid email address."
        : "Enter your email address.",
      password: password ? "" : "Enter your password.",
    };
    setIssues(errors);
    setError("");
    if (errors.email || errors.password) {
      (errors.email ? emailRef : passRef).current?.focus();
      return;
    }
    if (activating) {
      if (!/^[a-f0-9]{20}$/i.test(code)) {
        setError("Enter the 20-character activation code.");
        return;
      }
      if (
        Array.from(replacement).length < 12 ||
        new TextEncoder().encode(replacement).length > 72 ||
        !/[^+0-9 ().-]/u.test(replacement) ||
        replacement.trim() !== replacement ||
        replacement.toLowerCase() === email.toLowerCase()
      ) {
        setError(
          "Use a unique passphrase of at least 12 characters and up to 72 bytes. Avoid a phone number, email or spaces at either end.",
        );
        return;
      }
      if (replacement !== confirm) {
        setError("The new passwords do not match.");
        return;
      }
    }
    setBusy(true);
    try {
      const user = await login(
        email,
        password,
        activating
          ? {
              activation_code: code,
              new_password: replacement,
              new_password_confirmation: confirm,
            }
          : undefined,
      );
      if (!user) {
        setActivating(true);
        setShow(false);
        return;
      }
      onSignedIn(user);
    } catch (e) {
      setError((e as Error).message);
      setShow(false);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="login-shell">
      <div className="city-panel">
        <Brand />
        <div className="headline">
          Your community.
          <br />
          <b>One place.</b>
        </div>
        <div className="landscape" aria-hidden="true" />
      </div>
      <div className="signin-area">
        <div className="signin-content">
          <div className="admin-label">
            <ShieldCheck size={17} /> Client Admin
          </div>
          <h1>{activating ? "Activate account" : "Welcome back"}</h1>
          <p>
            {activating
              ? "Enter the private code from your Super Admin and choose a new password for " +
                email +
                "."
              : "First sign-in? Use your full mobile number with country code as the password."}
          </p>
          <form onSubmit={submit} noValidate aria-busy={busy}>
            {activating ? (
              <div className="activation">
                <label htmlFor="invite">Activation code</label>
                <div className="field">
                  <KeyRound />
                  <input
                    id="invite"
                    required
                    autoFocus
                    autoComplete="one-time-code"
                    placeholder="20-character code"
                    value={code}
                    disabled={busy}
                    onChange={(e) =>
                      setCode(e.target.value.replace(/\s/g, "").toUpperCase())
                    }
                  />
                </div>
                <label htmlFor="new-secret">New password</label>
                <div className="field">
                  <LockKeyhole />
                  <input
                    id="new-secret"
                    required
                    type={show ? "text" : "password"}
                    autoComplete="new-password"
                    placeholder="At least 12 characters"
                    value={replacement}
                    disabled={busy}
                    onChange={(e) => setReplacement(e.target.value)}
                  />
                  <button
                    type="button"
                    className="reveal"
                    aria-label={show ? "Hide passwords" : "Show passwords"}
                    onClick={() => setShow(!show)}
                  >
                    {show ? <EyeOff /> : <Eye />}
                  </button>
                </div>
                <label htmlFor="confirm-secret">Confirm new password</label>
                <div className="field">
                  <LockKeyhole />
                  <input
                    id="confirm-secret"
                    required
                    type={show ? "text" : "password"}
                    autoComplete="new-password"
                    placeholder="Repeat your password"
                    disabled={busy}
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                  />
                </div>
                <button
                  className="reset-link"
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setActivating(false);
                    setShow(false);
                    setPassword("");
                    setCode("");
                    setReplacement("");
                    setConfirm("");
                    setError("");
                  }}
                >
                  Back to sign in
                </button>
              </div>
            ) : (
              <>
                <label htmlFor="email">Email address</label>
                <div className={"field " + (issues.email ? "invalid" : "")}>
                  <Mail />
                  <input
                    id="email"
                    name="email"
                    ref={emailRef}
                    type="email"
                    required
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    placeholder="Enter your email address"
                    disabled={busy}
                    value={email}
                    aria-invalid={!!issues.email}
                    aria-describedby="email-error"
                    onChange={(e) => {
                      setEmail(e.target.value);
                      setIssues({ ...issues, email: "" });
                      setError("");
                    }}
                  />
                </div>
                <div id="email-error" role="alert">
                  {issues.email}
                </div>
                <div className="pass-line">
                  <label htmlFor="password">Password</label>
                  <button
                    type="button"
                    className="reset-link"
                    onClick={() => help.current?.showModal()}
                  >
                    Forgot password?
                  </button>
                </div>
                <div className={"field " + (issues.password ? "invalid" : "")}>
                  <LockKeyhole />
                  <input
                    id="password"
                    name="password"
                    ref={passRef}
                    required
                    type={show ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    disabled={busy}
                    value={password}
                    aria-invalid={!!issues.password}
                    aria-describedby="password-error"
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setIssues({ ...issues, password: "" });
                      setError("");
                    }}
                  />
                  <button
                    type="button"
                    className="reveal"
                    disabled={busy}
                    aria-label={show ? "Hide password" : "Show password"}
                    onClick={() => setShow(!show)}
                  >
                    {show ? <EyeOff /> : <Eye />}
                  </button>
                </div>
                <div id="password-error" role="alert">
                  {issues.password}
                </div>
              </>
            )}
            {error && (
              <div className="auth-error" role="alert">
                <CircleAlert />
                {error}
              </div>
            )}
            <button className="login-submit" disabled={busy} type="submit">
              {busy ? (
                <>
                  <LoaderCircle className="spin" />
                  Signing in…
                </>
              ) : (
                <>
                  {activating ? "Activate and sign in" : "Sign in"}{" "}
                  <ArrowRight />
                </>
              )}
            </button>
          </form>
          <div className="secure-note">
            <LockKeyhole />
            Access is restricted to MYGateGuard client admins.
          </div>
        </div>
        <div className="auth-footer">© {new Date().getFullYear()} MYGateGuard</div>
      </div>
      <dialog ref={help} aria-labelledby="help-title">
        <button
          className="reveal close-help"
          type="button"
          aria-label="Close"
          onClick={() => help.current?.close()}
        >
          <X />
        </button>
        <KeyRound color="#057863" />
        <h2 id="help-title">Reset your password</h2>
        <p>
          Contact your MYGateGuard administrator for help. If you have not
          activated your account yet, ask for a replacement setup code.
        </p>
        <button className="login-submit" onClick={() => help.current?.close()}>
          Back to sign in
        </button>
      </dialog>
    </div>
  );
}
