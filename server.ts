import express, { Request, Response, NextFunction } from "express";
import path from "path";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";

// 1. Strict Request Validation Schemas
const ChatRequestSchema = z.object({
  message: z.string().trim().min(1).max(2000),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "model"]),
        text: z.string().trim().min(1).max(4000),
      })
    )
    .max(50)
    .optional(),
});

const SearchRequestSchema = z.object({
  query: z.string().trim().min(1).max(500),
});

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  // 2. Reverse Proxy & HTTPS Validation
  app.set("trust proxy", 1);
  app.disable("x-powered-by");

  // Force HTTPS through upstream proxy check
  app.use((req: Request, res: Response, next: NextFunction) => {
    const isHttps = req.secure || req.headers["x-forwarded-proto"] === "https";
    if (!isHttps && process.env.NODE_ENV === "production") {
      return res.redirect(301, `https://${req.headers.host}${req.url}`);
    }
    next();
  });

  // 3. Hardened Security Headers
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", "data:", "https:"],
          connectSrc: ["'self'", "https://generativelanguage.googleapis.com"],
          frameSrc: ["https:"],
          objectSrc: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'"],
          upgradeInsecureRequests: [],
        },
      },
      crossOriginEmbedderPolicy: false,
      hsts: {
        maxAge: 31536000,
        includeSubDomains: true,
        preload: true,
      },
      frameguard: { action: "deny" },
      referrerPolicy: { policy: "strict-origin-when-cross-origin" },
    })
  );

  // Restrict sensitive browser APIs
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader(
      "Permissions-Policy",
      "camera=(), microphone=(), geolocation=(), payment=(), usb=()"
    );
    next();
  });

  // 4. Rate Limiting (Prevent API key exhaustion & DoS)
  const apiLimiter = rateLimit({
    windowMs: 1 * 60 * 1000, // 1 minute
    max: 20, // Max 20 requests per minute per IP
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many requests. Please slow down." },
  });

  // 5. Strict Body Parsing with Payload Limits
  app.use(express.json({ limit: "16kb", strict: true }));

  // Initialize Gemini Client
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.error("FATAL: GEMINI_API_KEY environment variable is missing.");
    process.exit(1);
  }
  const ai = new GoogleGenAI({ apiKey });

  // 6. Secure JoeyPalmaAI Chat Endpoint
  app.post("/api/chat", apiLimiter, async (req: Request, res: Response) => {
    try {
      const parsed = ChatRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid request payload." });
      }

      const { message, history } = parsed.data;
      const systemInstruction =
        "You are JoeyPalmaAI, a friendly, witty, and helpful AI assistant living inside the user's browser-based cellphone. Answer concisely and keep the conversation fun and helpful.";

      const contents: Array<{ role: string; parts: [{ text: string }] }> = [];

      if (history && history.length > 0) {
        for (const msg of history) {
          contents.push({
            role: msg.role,
            parts: [{ text: msg.text }],
          });
        }
      }

      contents.push({
        role: "user",
        parts: [{ text: message }],
      });

      let response;
      try {
        response = await ai.models.generateContent({
          model: "gemini-2.5-flash",
          contents,
          config: { systemInstruction },
        });
      } catch (err: any) {
        if (err?.status === "UNAVAILABLE" || err?.message?.includes("503")) {
          response = await ai.models.generateContent({
            model: "gemini-2.5-flash-8b",
            contents,
            config: { systemInstruction },
          });
        } else {
          throw err;
        }
      }

      return res.status(200).json({ reply: response.text ?? "" });
    } catch (error) {
      console.error("JoeyPalmaAI Internal Error:", error);
      return res.status(500).json({ error: "Service temporarily unavailable." });
    }
  });

  // 7. Secure Search Endpoint
  app.post("/api/search", apiLimiter, async (req: Request, res: Response) => {
    try {
      const parsed = SearchRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: "Invalid search query." });
      }

      const { query } = parsed.data;

      let response;
      try {
        response = await ai.models.generateContent({
          model: "gemini-2.5-flash",
          contents: query,
          config: {
            tools: [{ googleSearch: {} }],
          },
        });
      } catch (err: any) {
        if (err?.status === "UNAVAILABLE" || err?.message?.includes("503")) {
          response = await ai.models.generateContent({
            model: "gemini-2.5-flash-8b",
            contents: query,
            config: {
              tools: [{ googleSearch: {} }],
            },
          });
        } else {
          throw err;
        }
      }

      return res.status(200).json({ result: response.text ?? "" });
    } catch (error) {
      console.error("Search Internal Error:", error);
      return res.status(500).json({ error: "Search failed." });
    }
  });

  // 8. Static / Vite Asset Serving
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(
      express.static(distPath, {
        dotfiles: "ignore",
        index: false,
        maxAge: "1d",
      })
    );
    app.get("*", (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  // 9. Global Error Boundary Handler
  app.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof SyntaxError && "body" in err) {
      return res.status(400).json({ error: "Malformed JSON payload." });
    }
    console.error("Unhandled System Error:", err);
    return res.status(500).json({ error: "Internal Server Error." });
  });

  app.listen(PORT, "127.0.0.1", () => {
    console.log(`[SECURE GATEWAY] Server active on port ${PORT}`);
  });
}

startServer();