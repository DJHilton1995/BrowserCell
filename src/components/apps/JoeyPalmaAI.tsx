// src/components/JoeyPalmaAi.tsx
import React, { useEffect, useState, useRef } from "react";
import nacl from "tweetnacl";
import { decode as b64decode } from "base64-js";

type Envelope = {
  payload: Record<string, any>;
  meta: Record<string, any>;
  signature: string;
};

function fromBase64(b64: string): Uint8Array {
  try {
    const s = atob(b64);
    const arr = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) arr[i] = s.charCodeAt(i);
    return arr;
  } catch {
    return b64decode(b64);
  }
}

/**
 * Canonicalize to match Python's:
 * json.dumps({"payload": payload, "meta": meta}, separators=(",", ":"), sort_keys=True)
 */
function canonicalize(obj: any): string {
  if (obj === null) return "null";
  if (typeof obj === "boolean") return obj ? "true" : "false";
  if (typeof obj === "number") {
    return Number.isFinite(obj) ? String(obj) : "null";
  }
  if (typeof obj === "string") return JSON.stringify(obj);
  if (Array.isArray(obj)) {
    return `[${obj.map((v) => canonicalize(v)).join(",")}]`;
  }
  const keys = Object.keys(obj).sort();
  const parts = keys.map((k) => `${JSON.stringify(k)}:${canonicalize(obj[k])}`);
  return `{${parts.join(",")}}`;
}

async function fetchVerifyKey(): Promise<Uint8Array> {
  const res = await fetch("/mcp/keys", { cache: "no-cache" });
  if (!res.ok) throw new Error("Failed to fetch MCP keys");
  const json = await res.json();
  const vk_b64 = json.verify_key_b64;
  return fromBase64(vk_b64);
}

export default function JoeyPalmaAi() {
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<{ role: string; text: string; verified?: boolean }[]>([]);
  const [status, setStatus] = useState<"idle" | "sending" | "offline" | "error">("idle");
  const verifyKeyRef = useRef<Uint8Array | null>(null);
  const lastKeyFetch = useRef<number>(0);
  const KEY_TTL_MS = 1000 * 60 * 5;

  useEffect(() => {
    (async () => {
      try {
        verifyKeyRef.current = await fetchVerifyKey();
        lastKeyFetch.current = Date.now();
      } catch (e) {
        console.warn("Could not fetch MCP verify key on mount", e);
      }
    })();
  }, []);

  async function ensureVerifyKey() {
    if (!verifyKeyRef.current || Date.now() - lastKeyFetch.current > KEY_TTL_MS) {
      verifyKeyRef.current = await fetchVerifyKey();
      lastKeyFetch.current = Date.now();
    }
    return verifyKeyRef.current!;
  }

  async function sendMessage() {
    const text = input.trim();
    if (!text) return;
    setMessages((m) => [...m, { role: "user", text }]);
    setInput("");
    setStatus("sending");

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text, history: [] }),
      });

      if (!res.ok) {
        const errText = await res.text();
        setMessages((m) => [...m, { role: "system", text: `Backend error: ${res.status} ${errText}` }]);
        setStatus("error");
        return;
      }

      const envelope: Envelope = await res.json();
      const vk = await ensureVerifyKey();

      const canonicalObj = { meta: envelope.meta, payload: envelope.payload };
      const canonical = canonicalize(canonicalObj);
      const canonicalBytes = new TextEncoder().encode(canonical);
      const sigBytes = fromBase64(envelope.signature);

      const verified = nacl.sign.detached.verify(canonicalBytes, sigBytes, vk);

      if (!verified) {
        setMessages((m) => [...m, { role: "assistant", text: "[UNVERIFIED] Response failed integrity check", verified: false }]);
        setStatus("error");
        // Try refetching key once
        try {
          verifyKeyRef.current = await fetchVerifyKey();
          lastKeyFetch.current = Date.now();
          const ok2 = nacl.sign.detached.verify(canonicalBytes, sigBytes, verifyKeyRef.current!);
          if (ok2) {
            setMessages((m) => [...m, { role: "assistant", text: envelope.payload.reply, verified: true }]);
            setStatus("idle");
            return;
          }
        } catch {
          // ignore
        }
        return;
      }

      setMessages((m) => [...m, { role: "assistant", text: envelope.payload.reply, verified: true }]);
      setStatus("idle");
    } catch (err) {
      console.error("Send error", err);
      setMessages((m) => [...m, { role: "system", text: "Unable to reach backend." }]);
      setStatus("offline");
    }
  }

  return (
    <div style={{ maxWidth: 720, margin: "0 auto", padding: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
        <h2 style={{ margin: 0 }}>JoeyPalmaAI</h2>
        <div style={{ color: "#888" }}>Status: {status}</div>
      </div>

      <div style={{ border: "1px solid rgba(0,0,0,0.08)", borderRadius: 8, padding: 12, minHeight: 220, overflowY: "auto" }}>
        {messages.map((m, i) => (
          <div key={i} style={{ marginBottom: 10 }}>
            <div style={{ fontSize: 12, color: "#666" }}>{m.role.toUpperCase()} {m.verified === false ? "• UNVERIFIED" : m.verified === true ? "• VERIFIED" : ""}</div>
            <div style={{ padding: 8, borderRadius: 6, background: m.role === "user" ? "rgba(124,58,237,0.06)" : "rgba(0,0,0,0.03)" }}>
              {m.text}
            </div>
          </div>
        ))}
      </div>

      <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              sendMessage();
            }
          }}
          placeholder="Message JoeyPalmaAI..."
          style={{ flex: 1, padding: 10, borderRadius: 8, border: "1px solid rgba(0,0,0,0.08)" }}
        />
        <button onClick={sendMessage} style={{ padding: "10px 14px", borderRadius: 8, background: "linear-gradient(90deg,#7c3aed,#ff6b6b)", color: "#fff", border: "none" }}>
          Send
        </button>
      </div>
    </div>
  );
}
