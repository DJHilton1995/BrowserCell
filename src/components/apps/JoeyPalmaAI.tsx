// src/components/JoeyPalmaAi.tsx
import React, { useEffect, useState, useRef } from "react";
import nacl from "tweetnacl";
import { toByteArray } from "base64-js";
import { Send, Bot, Sparkles, Loader2 } from 'lucide-react';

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
    return toByteArray(b64);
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

export function JoeyPalmaAIApp() {
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<{ role: string; text: string; verified?: boolean }[]>([]);
  const [status, setStatus] = useState<"idle" | "sending" | "offline" | "error">("idle");
  const verifyKeyRef = useRef<Uint8Array | null>(null);
  const lastKeyFetch = useRef<number>(0);
  const endRef = useRef<HTMLDivElement>(null);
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

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, status]);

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
    <div className="flex-1 bg-zinc-950 text-zinc-100 flex flex-col h-full overflow-hidden">
      {/* Header */}
      <div className="bg-blue-900 border-b border-blue-800 px-4 pt-10 pb-4 flex items-center gap-3">
        <div className="w-10 h-10 bg-blue-500 rounded-full flex items-center justify-center shadow-[0_0_15px_rgba(59,130,246,0.5)]">
          <Bot size={22} className="text-white" />
        </div>
        <div>
          <h2 className="font-semibold text-white flex items-center gap-1">
            JoeyPalmaAI <Sparkles size={14} className="text-blue-300" />
          </h2>
          <p className="text-xs text-blue-300">Powered by Gemini & MCP - {status}</p>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-5 bg-zinc-950">
        {messages.map((msg, idx) => (
          <div key={idx} className={`flex gap-3 max-w-[85%] ${msg.role === 'user' ? 'self-end' : 'self-start'}`}>
            {msg.role !== 'user' && (
              <div className="w-8 h-8 rounded-full bg-blue-900 flex items-center justify-center flex-shrink-0 mt-1">
                <Bot size={16} className="text-blue-400" />
              </div>
            )}
            <div className={`px-4 py-2.5 rounded-2xl text-sm leading-relaxed ${
              msg.role === 'user' 
                ? 'bg-blue-600 text-white rounded-tr-sm' 
                : 'bg-zinc-800 text-zinc-200 rounded-tl-sm border border-zinc-700'
            }`}>
              {msg.text}
              {msg.verified === false && <span className="block text-[10px] tracking-wider font-semibold text-red-400 mt-1.5 opacity-80 uppercase">• Unverified Signature</span>}
              {msg.verified === true && <span className="block text-[10px] tracking-wider font-semibold text-green-400 mt-1.5 opacity-80 uppercase">• Verified Signature</span>}
            </div>
          </div>
        ))}
        {status === 'sending' && (
          <div className="flex gap-3 self-start max-w-[85%]">
            <div className="w-8 h-8 rounded-full bg-blue-900 flex items-center justify-center flex-shrink-0 mt-1">
              <Loader2 size={16} className="text-blue-400 animate-spin" />
            </div>
            <div className="px-4 py-3 rounded-2xl bg-zinc-800 rounded-tl-sm border border-zinc-700 flex items-center gap-1 text-zinc-400 text-sm">
               Thinking...
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* Input */}
      <form onSubmit={(e) => { e.preventDefault(); sendMessage(); }} className="bg-zinc-900 border-t border-zinc-800 p-3 flex items-center gap-2 mb-4">
        <input 
          type="text" 
          value={input}
          onChange={e => setInput(e.target.value)}
          placeholder="Message JoeyPalmaAI..."
          className="flex-1 bg-zinc-800 rounded-full px-4 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/50 text-white placeholder-zinc-500 border border-zinc-700"
        />
        <button 
          type="submit"
          disabled={!input.trim() || status === 'sending'}
          className="w-10 h-10 bg-blue-600 rounded-full flex items-center justify-center text-white disabled:opacity-50 transition-opacity flex-shrink-0 shadow-[0_0_10px_rgba(37,99,235,0.4)]"
        >
          <Send size={18} className="-ml-0.5" />
        </button>
      </form>
    </div>
  );
}
