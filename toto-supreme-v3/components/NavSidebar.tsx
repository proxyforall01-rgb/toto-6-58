"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard, History, BarChart3, Sparkles,
  FlaskConical, RefreshCw, Database, Menu, X,
} from "lucide-react";
import { useState, useEffect } from "react";

const NAV = [
  { href: "/",           label: "Overview",   icon: LayoutDashboard },
  { href: "/history",    label: "History",    icon: History },
  { href: "/statistics", label: "Statistics", icon: BarChart3 },
  { href: "/generator",  label: "Prediction", icon: Sparkles },
  { href: "/backtest",   label: "Backtest",   icon: FlaskConical },
];

type Status = "idle" | "running" | "done" | "error";

export default function NavSidebar() {
  const path = usePathname();
  const [open,          setOpen]          = useState(false);
  const [latestStatus,  setLatestStatus]  = useState<Status>("idle");
  const [historyStatus, setHistoryStatus] = useState<Status>("idle");
  const [msg,    setMsg]    = useState("");
  const [isErr,  setIsErr]  = useState(false);
  const [detail, setDetail] = useState("");

  const busy = latestStatus === "running" || historyStatus === "running";

  // Close drawer on route change
  useEffect(() => { setOpen(false); }, [path]);

  // Lock body scroll when drawer is open on mobile
  useEffect(() => {
    if (open) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => { document.body.style.overflow = ""; };
  }, [open]);

  function flash(text: string, err = false, extra = "") {
    setMsg(text); setIsErr(err); setDetail(extra);
    if (!err) setTimeout(() => { setMsg(""); setDetail(""); }, 8000);
  }

  async function runScrape(mode?: "history") {
    const setter = mode === "history" ? setHistoryStatus : setLatestStatus;
    setter("running");
    setMsg(""); setDetail("");
    try {
      const url = mode === "history"
        ? "/api/trigger?mode=history&pages=60&delay=600"
        : "/api/trigger";
      const res  = await fetch(url, { method: "POST" });
      const json = await res.json();
      if (!json.ok && json.error) {
        setter("error");
        flash(`❌ ${json.error}`, true, (json.log ?? []).slice(-3).join("\n"));
      } else {
        setter("done");
        flash(
          json.message ?? "Done", false,
          `Found: ${json.draws_found ?? 0} · Inserted: ${json.inserted ?? 0} · Skipped: ${json.skipped ?? 0}`
        );
        if ((json.inserted ?? 0) > 0) setTimeout(() => window.location.reload(), 1800);
        setTimeout(() => setter("idle"), 10000);
      }
    } catch (err) {
      setter("error");
      flash(`❌ ${err instanceof Error ? err.message : "Network error"}`, true);
    }
  }

  // ── Sidebar content (shared between desktop and mobile drawer) ────────────
  const SidebarContent = () => (
    <>
      {/* Logo */}
      <div className="px-5 py-5 border-b border-[#1e2d5a] flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl ring-pulse flex-shrink-0"
               style={{ background: "linear-gradient(135deg,#6366f1,#818cf8)", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <span className="text-white font-bold text-sm font-mono">6/58</span>
          </div>
          <div>
            <div className="font-bold text-white text-sm leading-tight">Supreme Toto</div>
            <div className="text-[10px] text-slate-500 font-mono tracking-wide">STATISTICAL ANALYZER</div>
          </div>
        </div>
        {/* Close button — only visible in mobile drawer */}
        <button onClick={() => setOpen(false)}
          className="md:hidden p-1.5 rounded-lg text-slate-500 hover:text-white hover:bg-[#0d1540] transition-all">
          <X size={18} />
        </button>
      </div>

      {/* Nav links */}
      <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto">
        {NAV.map(({ href, label, icon: Icon }) => {
          const active = href === "/" ? path === "/" : path.startsWith(href);
          return (
            <Link key={href} href={href}
              className={`flex items-center gap-3 px-3 py-3 rounded-xl text-sm font-medium transition-all ${
                active ? "nav-active" : "text-slate-400 hover:text-slate-200 hover:bg-[#0d1540]"
              }`}>
              <Icon size={17} />
              {label}
            </Link>
          );
        })}
      </nav>

      {/* Data controls */}
      <div className="px-3 pb-5 space-y-2 flex-shrink-0">
        <button onClick={() => runScrape()} disabled={busy}
          className="w-full flex items-center justify-center gap-2 px-3 py-3 rounded-xl text-xs font-medium transition-all bg-indigo-600/20 text-indigo-400 border border-indigo-600/30 hover:bg-indigo-600/30 disabled:opacity-40">
          <RefreshCw size={13} className={latestStatus === "running" ? "animate-spin" : ""} />
          {latestStatus === "running" ? "Fetching…" : "Fetch latest draws"}
        </button>

        <button onClick={() => runScrape("history")} disabled={busy}
          className="w-full flex items-center justify-center gap-2 px-3 py-3 rounded-xl text-xs font-medium transition-all bg-emerald-600/15 text-emerald-400 border border-emerald-600/30 hover:bg-emerald-600/25 disabled:opacity-40">
          <Database size={13} className={historyStatus === "running" ? "animate-pulse" : ""} />
          <span className="text-center leading-tight">
            {historyStatus === "running" ? "Importing — please wait…" : "Import full history (Lottolyzer)"}
          </span>
        </button>

        {historyStatus === "running" && (
          <p className="text-[10px] text-center text-slate-600 px-1 leading-relaxed">
            Fetching ~55 pages · ~2,750 draws · takes 1–2 min
          </p>
        )}

        {msg && (
          <div className={`rounded-lg px-2.5 py-2 text-[10px] leading-relaxed break-words ${
            isErr ? "bg-red-500/10 border border-red-500/20 text-red-400"
                  : "bg-emerald-500/10 border border-emerald-500/20 text-emerald-400"
          }`}>
            <div>{msg}</div>
            {detail && <div className="text-slate-600 mt-1 font-mono text-[9px] break-all">{detail}</div>}
          </div>
        )}

        <div className="rounded-lg p-3" style={{ background: "#0d1540", border: "1px solid #1e2d5a" }}>
          <p className="text-[10px] leading-relaxed text-slate-500">
            ⚠️ Lottery draws are random. This tool analyses historical data only and{" "}
            <span className="text-yellow-500/80">cannot guarantee winning results.</span>
          </p>
        </div>
      </div>
    </>
  );

  return (
    <>
      {/* ── Mobile top bar (visible only < md) ─────────────────────────────── */}
      <header className="mobile-topbar">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg flex-shrink-0"
               style={{ background: "linear-gradient(135deg,#6366f1,#818cf8)", display: "flex", alignItems: "center", justifyContent: "center" }}>
            <span className="text-white font-bold text-[10px] font-mono">6/58</span>
          </div>
          <span className="font-bold text-white text-sm">Supreme Toto</span>
        </div>
        <button onClick={() => setOpen(true)}
          className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-[#0d1540] transition-all"
          aria-label="Open menu">
          <Menu size={22} />
        </button>
      </header>

      {/* ── Mobile drawer overlay ────────────────────────────────────────────── */}
      {open && (
        <div className="sidebar-overlay md:hidden" onClick={() => setOpen(false)} aria-hidden />
      )}

      {/* ── Sidebar (desktop: fixed; mobile: slide-in drawer) ───────────────── */}
      <aside
        className={`
          fixed top-0 left-0 h-screen w-[15rem] flex flex-col z-50
          border-r border-[#1e2d5a] transition-transform duration-300 ease-in-out
          ${open ? "translate-x-0" : "-translate-x-full"}
          md:translate-x-0
        `}
        style={{ background: "#080d2a" }}
      >
        <SidebarContent />
      </aside>
    </>
  );
}
