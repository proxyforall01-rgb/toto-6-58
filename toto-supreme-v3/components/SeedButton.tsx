"use client";
import { useState } from "react";

export default function SeedButton({ className }: { className?: string }) {
  const [status, setStatus] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [message, setMessage] = useState("");

  async function seed() {
    setStatus("loading");
    setMessage("");
    try {
      const res = await fetch("/api/seed-demo");
      const json = await res.json();
      if (!res.ok) {
        setStatus("error");
        setMessage(json.error ?? "Unknown error");
      } else {
        setStatus("done");
        setMessage(json.message);
        // Reload page after short delay so server components re-fetch
        setTimeout(() => window.location.reload(), 1200);
      }
    } catch (err) {
      setStatus("error");
      setMessage(err instanceof Error ? err.message : "Network error");
    }
  }

  if (status === "done") {
    return (
      <span className={className}>
        ✅ {message}
      </span>
    );
  }

  if (status === "error") {
    return (
      <span className={className} style={{ color: "#f87171" }}>
        ❌ {message}{" "}
        <button onClick={seed} className="underline hover:no-underline">retry</button>
      </span>
    );
  }

  return (
    <button
      onClick={seed}
      disabled={status === "loading"}
      className={`${className} hover:underline disabled:opacity-60 disabled:cursor-not-allowed`}
    >
      {status === "loading" ? "Loading…" : "load sample data"}
    </button>
  );
}
