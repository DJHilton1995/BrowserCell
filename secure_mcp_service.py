#!/usr/bin/env python3
# ai_mcp_service.py
"""
FastAPI AI + MCP service.
- /api/chat -> returns signed envelope { payload, meta, signature }
- /mcp/keys -> returns current verify key (base64)
- /mcp/rotate -> rotate signing key (protected by MCP_ADMIN_TOKEN header)
- /mcp/audit -> recent audit entries
- /health -> health check
Run:
  uvicorn ai_mcp_service:app --host 0.0.0.0 --port 8443
Or run via Dockerfile below.
"""

import os
import time
import json
import base64
import logging
import secrets
import hashlib
from typing import Optional, Dict, Any, List
from fastapi import FastAPI, Request, HTTPException, Header
from pydantic import BaseModel
from nacl.signing import SigningKey, VerifyKey
from nacl.encoding import RawEncoder
from starlette.responses import JSONResponse
from starlette.middleware.cors import CORSMiddleware

# Logging
logging.basicConfig(level=os.getenv("LOG_LEVEL", "INFO"))
log = logging.getLogger("ai-mcp")

# Config via env
SIGNING_KEY_B64 = os.getenv("SIGNING_KEY_B64")  # optional pre-seeded key (base64 raw 32 bytes)
KEY_ROTATION_SECONDS = int(os.getenv("KEY_ROTATION_SECONDS", "3600"))  # rotate hourly by default
TRUSTED_ORIGINS = os.getenv("TRUSTED_ORIGINS", "http://localhost:3000").split(",")
MCP_ADMIN_TOKEN = os.getenv("MCP_ADMIN_TOKEN", "changeme")  # rotate in prod

app = FastAPI(title="AI + MCP Service")

# CORS: allow your frontend origin(s)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o for o in TRUSTED_ORIGINS if o],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# In-memory key store (replace with HSM/KMS in prod)
class KeyStore:
    def __init__(self, seed_b64: Optional[str] = None):
        if seed_b64:
            sk_bytes = base64.b64decode(seed_b64)
            if len(sk_bytes) not in (32, 64):
                raise ValueError("SIGNING_KEY_B64 must decode to 32 or 64 bytes")
            # If 64 bytes (seed+pub), take first 32 as seed
            if len(sk_bytes) == 64:
                sk_bytes = sk_bytes[:32]
            self._signing_key = SigningKey(sk_bytes)
        else:
            self._signing_key = SigningKey.generate()
        self._last_rotated = int(time.time())

    def current_signing_key(self) -> SigningKey:
        now = int(time.time())
        if now - self._last_rotated > KEY_ROTATION_SECONDS:
            self.rotate()
        return self._signing_key

    def current_verify_key_b64(self) -> str:
        vk = self._signing_key.verify_key.encode(RawEncoder)
        return base64.b64encode(vk).decode()

    def rotate(self):
        log.info("Rotating signing key")
        self._signing_key = SigningKey.generate()
        self._last_rotated = int(time.time())

keystore = KeyStore(seed_b64=SIGNING_KEY_B64)

# Simple append-only audit log (in-memory). Persist in prod.
AUDIT_LOG: List[Dict[str, Any]] = []

# Request/response models
class ChatRequest(BaseModel):
    message: str
    history: Optional[list] = []

class SignedEnvelope(BaseModel):
    payload: Dict[str, Any]
    meta: Dict[str, Any]
    signature: str  # base64

# Replace this with your real model call (OpenAI, HF, local LLM)
def generate_reply(message: str, history: list) -> str:
    persona = "JoeyPalmaAI — sharp, witty, concise."
    # Placeholder deterministic reply (for demo). Replace with model integration.
    reply = f"{persona} You said: {message[:400]}. Concise take: {message[::-1][:200]}"
    return reply

def canonical_bytes_for_sign(payload: Dict[str, Any], meta: Dict[str, Any]) -> bytes:
    """
    Produce canonical bytes matching Python's:
    json.dumps({"payload": payload, "meta": meta}, separators=(",", ":"), sort_keys=True).encode()
    """
    obj = {"payload": payload, "meta": meta}
    s = json.dumps(obj, separators=(",", ":"), sort_keys=True, ensure_ascii=False)
    return s.encode("utf-8")

def make_envelope(reply_text: str, request_id: str, seq: int = 0) -> SignedEnvelope:
    payload = {"reply": reply_text}
    meta = {
        "timestamp": int(time.time()),
        "request_id": request_id,
        "seq": seq,
        "algorithm": "ed25519",
        "signer": "ai-mcp-service",
    }
    to_sign = canonical_bytes_for_sign(payload, meta)
    sk = keystore.current_signing_key()
    sig = sk.sign(to_sign).signature  # raw signature bytes
    signature_b64 = base64.b64encode(sig).decode()
    # append to audit log
    payload_hash = base64.b64encode(hashlib.sha256(json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode()).digest()).decode()
    AUDIT_LOG.append({
        "request_id": request_id,
        "meta": meta,
        "signature": signature_b64,
        "payload_hash": payload_hash,
    })
    return SignedEnvelope(payload=payload, meta=meta, signature=signature_b64)

@app.post("/api/chat")
async def chat_endpoint(req: ChatRequest, origin: Optional[str] = Header(None)):
    # Basic origin check
    if origin and origin not in TRUSTED_ORIGINS:
        log.warning("Blocked origin: %s", origin)
        raise HTTPException(status_code=403, detail="Origin not allowed")

    request_id = secrets.token_urlsafe(12)
    log.info("Chat request %s: %s", request_id, req.message[:120])

    # Generate reply (replace with real model call)
    reply_text = generate_reply(req.message, req.history or [])

    # Build signed envelope
    envelope = make_envelope(reply_text, request_id, seq=len(AUDIT_LOG))

    return JSONResponse(status_code=200, content=envelope.dict())

@app.get("/mcp/keys")
async def mcp_keys():
    vk_b64 = keystore.current_verify_key_b64()
    return {"algorithm": "ed25519", "verify_key_b64": vk_b64, "rotated_at": keystore._last_rotated}

@app.post("/mcp/rotate")
async def mcp_rotate(admin_token: Optional[str] = Header(None)):
    expected = MCP_ADMIN_TOKEN
    if not expected or admin_token != expected:
        raise HTTPException(status_code=403, detail="forbidden")
    keystore.rotate()
    return {"status": "rotated", "verify_key_b64": keystore.current_verify_key_b64()}

@app.get("/mcp/audit")
async def mcp_audit(limit: int = 50):
    return {"count": len(AUDIT_LOG), "recent": AUDIT_LOG[-limit:]}

@app.get("/health")
async def health():
    return {"status": "ok", "time": int(time.time())}
