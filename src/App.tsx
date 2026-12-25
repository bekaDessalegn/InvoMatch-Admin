import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";

import logo from "./assets/logo.png";
import { Analytics } from "./pages/Analytics";
import { Deliveries } from "./pages/Deliveries";
import { Invoices } from "./pages/Invoices";
import { Legal } from "./pages/Legal";
import { Notifications } from "./pages/Notifications";
import { Overview } from "./pages/Overview";
import { People } from "./pages/People";
import { Plans } from "./pages/Plans";
import { Settings } from "./pages/Settings";
import { StorePage } from "./pages/StorePage";
import { Stores } from "./pages/Stores";
import { useRoute } from "./router";
import { Search } from "./Search";
import { supabase } from "./supabase";
import { Icon, type IconName } from "./ui";

const NAV: { id: string; label: string; icon: IconName }[][] = [
  [
    { id: "overview", label: "Overview", icon: "overview" },
    { id: "analytics", label: "Analytics", icon: "analytics" },
  ],
  [
    { id: "stores", label: "Stores", icon: "stores" },
    { id: "people", label: "People", icon: "people" },
    { id: "invoices", label: "Invoices", icon: "invoices" },
    { id: "deliveries", label: "Deliveries", icon: "deliveries" },
  ],
  [
    { id: "notifications", label: "Notifications", icon: "notifications" },
    { id: "plans", label: "Plans", icon: "plans" },
    { id: "legal", label: "Legal", icon: "legal" },
    { id: "settings", label: "Settings", icon: "settings" },
  ],
];

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);

  if (!ready) return null;
  if (!session) return <Login />;
  return <Shell email={session.user.email ?? ""} />;
}

function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const { error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (authError) setError(authError.message);
  }

  return (
    <main className="login">
      <form onSubmit={submit}>
        <img src={logo} alt="" width={52} height={52} />
        <h1>InvoMatch Admin</h1>
        <p>For the people who run InvoMatch. Store owners use the app.</p>
        <label>Email<input className="field" type="email" autoComplete="username" value={email} onChange={(event) => setEmail(event.target.value)} required autoFocus /></label>
        <label>Password<input className="field" type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
      </form>
    </main>
  );
}

function Shell({ email }: { email: string }) {
  const { parts } = useRoute();
  const [menu, setMenu] = useState(false);
  const [searching, setSearching] = useState(false);
  const page = parts[0] ?? "overview";
  const place = parts.join("/");

  useEffect(() => {
    setMenu(false);
    window.scrollTo(0, 0);
  }, [place]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearching(true);
      } else if (event.key === "Escape") setMenu(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const command = /Mac|iPhone|iPad/.test(navigator.userAgent) ? "⌘K" : "Ctrl K";
  const known = NAV.flat().some((item) => item.id === page);

  return (
    <div className="shell">
      <header className="topbar">
        <button className="icon-btn" aria-label="Menu" aria-expanded={menu} onClick={() => setMenu(!menu)}><Icon name={menu ? "close" : "menu"} /></button>
        <img src={logo} alt="" width={26} height={26} /><strong>InvoMatch Admin</strong>
        <button className="icon-btn" aria-label="Search" onClick={() => setSearching(true)}><Icon name="search" /></button>
      </header>
      {menu && <div className="side-back" onClick={() => setMenu(false)} />}
      <aside className={menu ? "side open" : "side"}>
        <a className="brand" href="#/overview"><img src={logo} alt="" width={30} height={30} /><span>InvoMatch<small>{import.meta.env.MODE === "test" ? "Test admin" : "Admin"}</small></span></a>
        <button className="find" onClick={() => setSearching(true)}><Icon name="search" />Search<kbd>{command}</kbd></button>
        <nav aria-label="Main">
          {NAV.map((group, index) => (
            <div key={index}>
              {group.map((item) => <a key={item.id} href={`#/${item.id}`} aria-current={page === item.id ? "page" : undefined}><Icon name={item.icon} />{item.label}</a>)}
            </div>
          ))}
        </nav>
        <div className="me">
          <span title={email}>{email}</span>
          <button onClick={() => supabase.auth.signOut()}><Icon name="signout" />Sign out</button>
        </div>
      </aside>
      <main className="main" key={known ? page : "overview"}>{view(parts, known)}</main>
      {searching && <Search onClose={() => setSearching(false)} />}
    </div>
  );
}

function view(parts: string[], known: boolean): ReactNode {
  const [page, id, tab = ""] = parts;
  if (!known) return <Overview />;
  switch (page) {
    case "analytics": return <Analytics />;
    case "stores": return id ? <StorePage key={id} id={id} tab={["invoices", "deliveries", "access", "features"].includes(tab) ? tab : ""} /> : <Stores />;
    case "people": return <People />;
    case "invoices": return <Invoices />;
    case "deliveries": return <Deliveries />;
    case "notifications": return <Notifications />;
    case "plans": return <Plans />;
    case "legal": return <Legal />;
    case "settings": return <Settings />;
    default: return <Overview />;
  }
}
