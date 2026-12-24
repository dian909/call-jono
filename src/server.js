"use strict";
/**
 * Call Jono — Twilio ConversationRelay voice NPC.
 *
 * HTTP:
 *   GET  /            browser text simulator (demo without a phone)
 *   GET  /health      liveness
 *   POST /voice       Twilio voice webhook -> TwiML <ConversationRelay>
 *   POST /api/chat    simulator: { sessionId, text } -> { reply, done }
 * WebSocket:
 *   /ws               ConversationRelay protocol (setup/prompt/interrupt/dtmf)
 *
 * Env: PORT (default 8080), PUBLIC_HOST (e.g. your-app.example.com, for wss URL),
 *      optional LLM_BASE_URL / LLM_API_KEY / LLM_MODEL (free tier only).
 */
const http = require("http");
const fs = require("fs");
const path = require("path");
const { WebSocketServer } = require("ws");
const { createSession, advance, greeting, openingAsk, NODES } = require("./quest");
const { chitchat } = require("./llm");

const PORT = Number(process.env.PORT || 8080);
const sessions = new Map(); // callSid / simulator id -> quest session

function xmlEscape(s) {
  return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function twiml(host) {
  const wsUrl = `wss://${host}/ws`;
  const welcome = `${greeting("en")} ${openingAsk("en")}`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Connect>
    <ConversationRelay url="${xmlEscape(wsUrl)}"
      welcomeGreeting="${xmlEscape(welcome)}"
      language="en-US"
      interruptible="any"
      dtmfDetection="true"
      hints="Jono, warung, Bu Sari, kos, gudang, wawancara, deposit, penipuan" />
  </Connect>
</Response>`;
}

async function jonoReply(session, utterance) {
  const result = advance(session, utterance);
  if (!result.matched && !result.done) {
    // Free-form chitchat via optional free-tier LLM; scripted fallback otherwise.
    const node = NODES[session.stage];
    const flavour = await chitchat({
      utterance,
      pendingQuestion: node ? node.ask[session.lang] : "",
      lang: session.lang,
    });
    if (flavour) return { reply: flavour, done: false };
  }
  return result;
}

function readBody(req) {
  return new Promise((resolve) => {
    let data = "";
    req.on("data", (c) => { data += c; if (data.length > 1e6) req.destroy(); });
    req.on("end", () => resolve(data));
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  try {
    if (req.method === "GET" && url.pathname === "/health") {
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ ok: true, sessions: sessions.size }));
    }
    if (req.method === "GET" && url.pathname === "/") {
      const html = fs.readFileSync(path.join(__dirname, "..", "public", "index.html"));
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      return res.end(html);
    }
    if (url.pathname === "/voice") {
      const host = process.env.PUBLIC_HOST || req.headers.host;
      res.writeHead(200, { "Content-Type": "text/xml" });
      return res.end(twiml(host));
    }
    if (req.method === "POST" && url.pathname === "/api/chat") {
      const body = JSON.parse((await readBody(req)) || "{}");
      const id = String(body.sessionId || "sim");
      if (!sessions.has(id) || body.reset) sessions.set(id, createSession());
      const session = sessions.get(id);
      if (!body.text) {
        res.writeHead(200, { "Content-Type": "application/json" });
        return res.end(JSON.stringify({
          reply: `${greeting(session.lang)} ${openingAsk(session.lang)}`, done: false,
        }));
      }
      const { reply, done } = await jonoReply(session, body.text);
      res.writeHead(200, { "Content-Type": "application/json" });
      return res.end(JSON.stringify({ reply, done, choices: session.choices, score: session.score }));
    }
    res.writeHead(404, { "Content-Type": "text/plain" });
    res.end("not found");
  } catch (err) {
    console.error(err);
    res.writeHead(500, { "Content-Type": "text/plain" });
    res.end("error");
  }
});

const wss = new WebSocketServer({ server, path: "/ws" });

wss.on("connection", (ws) => {
  let callSid = null;
  ws.on("message", async (raw) => {
    let msg;
    try { msg = JSON.parse(raw.toString()); } catch { return; }
    switch (msg.type) {
      case "setup": {
        callSid = msg.callSid || `call-${Date.now()}`;
        sessions.set(callSid, createSession());
        console.log("setup", callSid);
        break;
      }
      case "prompt": {
        if (!callSid || !sessions.has(callSid)) {
          callSid = callSid || `call-${Date.now()}`;
          sessions.set(callSid, createSession());
        }
        const session = sessions.get(callSid);
        const { reply, done } = await jonoReply(session, msg.voicePrompt || "");
        // Stream sentence-by-sentence so TTS starts fast; last:true ends turn.
        const parts = reply.match(/[^.!?]+[.!?]+["']?\s*/g) || [reply];
        parts.forEach((token, i) => {
          ws.send(JSON.stringify({
            type: "text", token, last: i === parts.length - 1, interruptible: true,
          }));
        });
        if (done) {
          setTimeout(() => {
            try { ws.send(JSON.stringify({ type: "end", handoffData: JSON.stringify({ choices: session.choices, score: session.score }) })); } catch {}
          }, 1500);
        }
        break;
      }
      case "interrupt":
        console.log("interrupt", callSid, msg.utteranceUntilInterrupt || "");
        break;
      case "dtmf":
        console.log("dtmf", callSid, msg.digit);
        break;
      case "error":
        console.error("relay error", callSid, msg.description);
        break;
      default:
        break;
    }
  });
  ws.on("close", () => { if (callSid) sessions.delete(callSid); });
});

if (require.main === module) {
  server.listen(PORT, () => console.log(`Call Jono listening on :${PORT}`));
}

module.exports = { server, twiml };
