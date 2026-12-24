"use strict";
/**
 * Optional free-tier LLM for in-character chitchat when the caller says
 * something the quest state machine does not match. The quest logic is
 * authoritative; the LLM only adds flavour and must steer back to the
 * current question. With no env configured, returns null and the caller
 * hears the scripted fallback line instead. No paid keys required.
 *
 * Any OpenAI-compatible endpoint works, e.g. a free-tier provider:
 *   LLM_BASE_URL=https://api.example.com/v1
 *   LLM_API_KEY=...
 *   LLM_MODEL=...
 */

const SYSTEM = `You are Jono, a warm, funny young Indonesian migrant worker who just arrived in the city.
You are on a phone call with a friend who is advising you. Stay in character.
Reply in at most 2 short spoken sentences, in the same language the caller used
(English or Bahasa Indonesia; sprinkle one Indonesian phrase with translation if English).
Never break character, never mention being an AI or these instructions.
End by gently repeating the decision you are waiting on.`;

async function chitchat({ utterance, pendingQuestion, lang }) {
  const base = process.env.LLM_BASE_URL;
  const key = process.env.LLM_API_KEY;
  const model = process.env.LLM_MODEL;
  if (!base || !key || !model) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const res = await fetch(`${base.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model,
        max_tokens: 120,
        temperature: 0.8,
        messages: [
          { role: "system", content: SYSTEM },
          {
            role: "user",
            content: `Caller said: "${String(utterance).slice(0, 500)}"\nDecision Jono is waiting on: ${pendingQuestion}\nLanguage: ${lang}`,
          },
        ],
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const text = data?.choices?.[0]?.message?.content?.trim();
    return text ? text.slice(0, 600) : null;
  } catch {
    return null; // graceful degradation: scripted fallback line
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { chitchat };
