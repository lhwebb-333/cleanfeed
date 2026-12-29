import { useState } from "react";

const API_BASE = import.meta.env.VITE_API_URL || "";

export function DigestSignup() {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState(null); // null | "sending" | "done" | "error"

  async function handleSubmit(e) {
    e.preventDefault();
    if (!email.trim()) return;
    setStatus("sending");
    try {
      const res = await fetch(`${API_BASE}/api/subscribe`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = await res.json();
      if (data.ok) {
        setStatus("done");
        setEmail("");
      } else {
        setStatus("error");
      }
    } catch {
      setStatus("error");
    }
  }

  return (
    <div className="cf-digest" id="digest">
      <p className="cf-digest-title">The morning digest</p>
      <p className="cf-digest-text">
        The morning edition in your inbox at 7:00 am ET: the biggest stories and the top story on each beat. No tracking pixels, no click counting, one-click unsubscribe.
      </p>
      {status === "done" ? (
        <p className="cf-digest-done" role="status">Subscribed. Your first digest arrives tomorrow at 7:00 am ET.</p>
      ) : (
        <form onSubmit={handleSubmit} className="cf-digest-form">
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            aria-label="Email address"
            required
          />
          <button type="submit" disabled={status === "sending"}>
            {status === "sending" ? "Subscribing…" : "Subscribe"}
          </button>
        </form>
      )}
      {status === "error" && (
        <p className="cf-digest-error" role="alert">That didn't go through. Check the address and try again.</p>
      )}
    </div>
  );
}
