"use strict";
const { test } = require("node:test");
const assert = require("node:assert");
const { createSession, advance } = require("../src/quest");
const { twiml } = require("../src/server");

test("happy path: warn scam -> help warung -> see room first", () => {
  const s = createSession();
  let r = advance(s, "That's a scam, don't transfer anything!");
  assert.match(r.reply, /blocked the number/);
  r = advance(s, "Help her with the crates");
  assert.match(r.reply, /nasi campur/);
  r = advance(s, "See the room first tomorrow");
  assert.equal(r.done, true);
  assert.match(r.reply, /warn_scam, help_warung, see_first/); // remembers choices
  assert.ok(s.score.safety >= 4 && s.score.trust >= 3);
});

test("bad advice path still protects Jono and finishes", () => {
  const s = createSession();
  advance(s, "Take the online admin job, double money");
  advance(s, "Keep walking, you will be late");
  const r = advance(s, "Transfer the year, half price is cheap");
  assert.equal(r.done, true);
  assert.match(r.reply, /scam_admin, keep_walking, transfer_year/);
});

test("Bahasa Indonesia conversation", () => {
  const s = createSession();
  let r = advance(s, "Jangan, itu penipuan! Pilih gudang saja");
  assert.equal(s.lang, "id");
  assert.match(r.reply, /blokir|gudang/i);
  r = advance(s, "Bantu Bu Sari angkat peti");
  assert.match(r.reply, /nasi campur/);
  r = advance(s, "Lihat kamar dulu besok");
  assert.equal(r.done, true);
});

test("unmatched utterance gets in-character fallback, stage unchanged", () => {
  const s = createSession();
  const r = advance(s, "What is the weather like on Mars?");
  assert.equal(r.matched, false);
  assert.equal(s.stage, "intro");
  assert.match(r.reply, /warehouse/i);
});

test("language switch on request", () => {
  const s = createSession();
  const r = advance(s, "Bahasa Indonesia please");
  assert.equal(s.lang, "id");
  assert.match(r.reply, /Bahasa Indonesia/);
});

test("TwiML is ConversationRelay with wss url and welcome greeting", () => {
  const x = twiml("example.com");
  assert.match(x, /<ConversationRelay url="wss:\/\/example\.com\/ws"/);
  assert.match(x, /welcomeGreeting="[^"]*Jono/);
  assert.match(x, /interruptible="any"/);
});
