import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // JoeyPalmaAI Chat Endpoint
  app.post("/api/chat", async (req, res) => {
    try {
      const { message, history } = req.body;
      
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      
      // We'll use JoeyPalmaAI's persona for the system instruction.
      const systemInstruction = "You are JoeyPalmaAI, a friendly, witty, and helpful AI assistant living inside the user's browser-based cellphone. Answer concisely and keep the conversation fun and helpful.";
      
      const contents = [];
      if (history && history.length > 0) {
        history.forEach((msg: any) => {
          contents.push({
            role: msg.role,
            parts: [{ text: msg.text }]
          });
        });
      }
      contents.push({
        role: "user",
        parts: [{ text: message }]
      });

      const response = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: contents,
        config: {
            systemInstruction: systemInstruction,
        }
      });

      res.json({ reply: response.text });
    } catch (error) {
      console.error("JoeyPalmaAI Error:", error);
      res.status(500).json({ error: "Sorry, I'm offline right now." });
    }
  });

  // Browser Search Endpoint
  app.post("/api/search", async (req, res) => {
    try {
      const { query } = req.body;
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      
      const response = await ai.models.generateContent({
        model: "gemini-3.7-flash",
        contents: query,
        tools: [{ googleSearch: {} }]
      });

      res.json({ result: response.text });
    } catch (error) {
      console.error("Search Error:", error);
      res.status(500).json({ error: "Search failed." });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*all', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
