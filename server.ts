import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { createProxyMiddleware } from "http-proxy-middleware";

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT || 3000);

  // Where to forward API requests (Rust server)
  const RUST_SERVER_URL = process.env.RUST_SERVER_URL || "http://127.0.0.1:8443";

  // Basic middleware
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  // Proxy /api/* to the Rust backend
  app.use(
    "/api",
    createProxyMiddleware({
      target: RUST_SERVER_URL,
      changeOrigin: true,
      secure: false, // set true if Rust server uses valid TLS certs and you want verification
      pathRewrite: {
        "^/api": "/api", // keep path as-is; adjust if your Rust server expects different base path
      },
      on: {
        proxyReq: (proxyReq, req, res) => {
          // Optionally forward original host or other headers
          proxyReq.setHeader("x-forwarded-host", req.headers.host || "");
        },
        error: (err, req, res) => {
          console.error("Proxy error:", err);
          // @ts-ignore
          if (!res.headersSent) {
            // @ts-ignore
            res.status(502).json({ error: "Bad gateway: Rust backend unreachable" });
          }
        }
      }
    })
  );

  // Vite dev middleware in development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);

    // Fallback for SPA routes (let Vite handle index.html)
    app.use("*", async (req, res, next) => {
      // If request starts with /api it was already proxied above
      if (req.path.startsWith("/api")) return next();
      return vite.middlewares(req, res, next);
    });
  } else {
    // Production: serve static files from dist
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));

    // SPA fallback: serve index.html for non-API routes
    app.get("*", (req, res) => {
      if (req.path.startsWith("/api")) {
        return res.status(404).json({ error: "Not found" });
      }
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Passive server running on http://localhost:${PORT}`);
    console.log(`Proxying /api -> ${RUST_SERVER_URL}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
