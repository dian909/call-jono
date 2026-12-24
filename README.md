# Call Jono — a voice-first NPC adventure from Indonesia

> Phone a migrant worker named Jono and talk him through his first week in
> the city. He remembers what you tell him.

Built for the **Twilio Voice AI Hackathon** (Track 2: Voice-First NPC).

Most voice agents book appointments. Jono needs a friend. Callers speak
with Jono in real time over a real phone line powered by
**Twilio ConversationRelay**: he listens, can be interrupted naturally
(barge-in), reacts to advice, and remembers choices across a branching
3-minute mini-quest — spotting a scam job offer, helping a warung owner,
deciding who to trust. The agent is bilingual (English / Bahasa Indonesia,
switches when the caller does), keeps persona under pressure, and degrades
gracefully with in-character fallback lines if the model stalls — the quest
engine runs with **zero LLM** and an optional free-tier model only adds
chitchat flavour.

Jono is the lead character of *Petualangan Jono di Perantauan*, an
Indonesian animated short series — this is his first phone call.

## Architecture

```
Caller ──phone──▶ Twilio number ──voice webhook──▶ POST /voice (TwiML)
                        │                              │
                        │  ConversationRelay (STT/TTS, barge-in)
                        ▼                              ▼
                   WebSocket /ws  ◀──setup/prompt/interrupt──┐
                        │                                     │
                        ▼                                     │
              Quest state machine (src/quest.js) ── text tokens (streamed)
                        │
                        └─ optional free-tier LLM (src/llm.js) for chitchat
```

- `src/quest.js` — authoritative branching quest, scoring, memory of
  choices, EN/ID dialogue, fallbacks. Pure, unit-tested.
- `src/server.js` — HTTP (`/voice` TwiML, `/health`, simulator) +
  ConversationRelay WebSocket protocol (`setup` / `prompt` / `interrupt` /
  `dtmf` in, streamed `text` tokens with `last:true` out, `end` with
  handoff data).
- `src/llm.js` — optional OpenAI-compatible free-tier endpoint; 4s
  timeout, any failure falls back to scripted lines.
- `public/index.html` — browser text simulator using the same engine,
  for demoing without a phone.

## Run locally (free)

```bash
npm install
npm test          # quest + TwiML tests
npm start         # http://localhost:8080  (simulator)
```

## Connect a Twilio number

1. Deploy anywhere with HTTPS/WSS (free tier is fine), set
   `PUBLIC_HOST=your-app.example.com`.
2. In Twilio Console, set the number's **Voice webhook** to
   `https://your-app.example.com/voice` (POST).
3. Call the number. Say *"that's a scam"* — or *"jangan, itu penipuan"*.

Optional chitchat model (free tier only):

```bash
LLM_BASE_URL=https://api.example.com/v1 LLM_API_KEY=... LLM_MODEL=... npm start
```

## Demo script (under 3 minutes)

1. Call Jono; he presents the two job offers. Interrupt him mid-sentence —
   he stops and listens.
2. Warn him it's a scam → he blocks the number.
3. Tell him to help Bu Sari → free nasi campur + an honest room lead.
4. Switch to Bahasa Indonesia mid-call → he switches too.
5. Ending recap proves he remembered every choice.

## License

MIT
