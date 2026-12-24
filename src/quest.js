"use strict";
/**
 * Call Jono — branching mini-quest state machine.
 * Authoritative game logic: works with zero LLM (graceful fallback),
 * remembers every caller choice, bilingual EN/ID.
 */

const ID_WORDS = /\b(aku|saya|kamu|jangan|iya|tidak|nggak|enggak|pilih|kerja|uang|kos|bantu|tolong|hati|penipuan|tipu|gudang|warung|kamar|lihat|dulu|wawancara|besok|setuju|bagus|lanjut|pergi|tinggal|nama|halo|hai|selamat|terima|kasih|bahasa|indonesia)\b/i;

function detectLang(text, current) {
  if (!text) return current || "en";
  if (ID_WORDS.test(text)) return "id";
  return current || "en";
}

const NODES = {
  intro: {
    ask: {
      en: "I just arrived in the city with one bag and my mother's sambal. Listen, I already got two job offers. One: a warehouse interview tomorrow, real address, normal pay. Two: an online admin job, double pay, but they ask me to transfer a five hundred thousand rupiah deposit and send a photo of my ID card first. Which one should I take?",
      id: "Aku baru sampai di kota, bawa satu tas dan sambal dari ibu. Dengar, aku langsung dapat dua tawaran kerja. Satu: wawancara gudang besok, alamatnya jelas, gaji normal. Dua: admin online, gaji dua kali lipat, tapi minta transfer deposit lima ratus ribu dan foto KTP dulu. Aku pilih yang mana?",
    },
    choices: [
      {
        id: "warehouse",
        match: /\b(warehouse|gudang|interview|wawancara|first|one|satu|legit|real|safe|aman)\b/i,
        score: { safety: 2, trust: 1 },
        reply: {
          en: "Warehouse. Okay, okay. You are right, real work does not ask for a deposit. My mother says: kalau ragu, jangan transfer — if you doubt, do not transfer.",
          id: "Gudang. Oke, oke. Kamu benar, kerja beneran tidak minta deposit. Kata ibu: kalau ragu, jangan transfer.",
        },
        next: "warung",
      },
      {
        id: "scam_admin",
        match: /\b(admin|online|second|two|dua|deposit|double|cepat|money|uang)\b/i,
        score: { safety: -2, money: -2 },
        reply: {
          en: "The admin job? Hmm... wait. They just messaged again: transfer in ten minutes or the slot is gone. That pressure feels wrong. My hands are shaking. Let me not send it — I will go to the warehouse instead. Sorry, friend, I almost lost everything on day one.",
          id: "Admin online? Hmm... tunggu. Mereka chat lagi: transfer sepuluh menit atau slot hilang. Tekanan itu terasa salah. Tanganku gemetar. Aku tidak jadi kirim — aku ke gudang saja. Maaf ya, hampir saja semua hilang di hari pertama.",
        },
        next: "warung",
      },
      {
        id: "warn_scam",
        match: /\b(scam|penipuan|tipu|jangan|don'?t|never|no|tidak|nggak|hati|careful|danger|bahaya)\b/i,
        score: { safety: 3, trust: 2 },
        reply: {
          en: "Yes! You saw it too. It is a scam. I blocked the number. Terima kasih — thank you. You just saved my savings.",
          id: "Iya! Kamu juga lihat. Itu penipuan. Nomornya sudah aku blokir. Terima kasih, kamu menyelamatkan tabunganku.",
        },
        next: "warung",
      },
    ],
    fallback: {
      en: "Sorry, the terminal is so loud. Simple choice, friend: warehouse interview tomorrow, or the online admin who wants a deposit first?",
      id: "Maaf, terminalnya berisik sekali. Pilihan sederhana: wawancara gudang besok, atau admin online yang minta deposit dulu?",
    },
  },

  warung: {
    ask: {
      en: "Now I am walking to find a cheap room. An old lady, Bu Sari, is struggling with heavy crates outside her warung, her small food stall. If I help her I will be late checking rooms, but she looks so tired. Should I help her, or keep walking?",
      id: "Sekarang aku jalan cari kos murah. Ada ibu tua, Bu Sari, kesulitan angkat peti berat di depan warungnya. Kalau aku bantu, aku telat cari kos, tapi beliau kelihatan capek sekali. Aku bantu, atau lanjut jalan?",
    },
    choices: [
      {
        id: "help_warung",
        match: /\b(help|bantu|tolong|yes|iya|ya|angkat|carry|kind|baik)\b/i,
        score: { trust: 3 },
        reply: {
          en: "I helped her. And guess what? Bu Sari gives me free nasi campur and says her nephew rents rooms upstairs, honest price, no deposit games. Kebaikan dibalas kebaikan — kindness is repaid with kindness.",
          id: "Aku bantu beliau. Dan tebak? Bu Sari kasih nasi campur gratis dan bilang keponakannya sewakan kamar di atas, harga jujur, tanpa permainan deposit. Kebaikan dibalas kebaikan.",
        },
        next: "kos",
      },
      {
        id: "keep_walking",
        match: /\b(walk|jalan|keep|lanjut|late|telat|no|tidak|nggak|hurry|cepat|room|kos)\b/i,
        score: { trust: -1 },
        reply: {
          en: "Okay, keep walking. But my heart feels heavy... Bu Sari waved anyway. People here are kind even when I am not. I will remember that.",
          id: "Oke, lanjut jalan. Tapi hatiku berat... Bu Sari tetap melambai. Orang sini baik, bahkan saat aku tidak. Aku akan ingat itu.",
        },
        next: "kos",
      },
    ],
    fallback: {
      en: "The crates are really heavy, friend. Help Bu Sari, or keep walking to find a room?",
      id: "Petinya berat sekali. Bantu Bu Sari, atau lanjut jalan cari kos?",
    },
  },

  kos: {
    ask: {
      en: "Last problem tonight. A man offers a room half price, but only if I transfer a full year now, no visiting allowed, tonight only. Or I take the normal room and see it first tomorrow. What do I do?",
      id: "Masalah terakhir malam ini. Ada orang tawarkan kamar setengah harga, tapi harus transfer setahun penuh sekarang, tidak boleh lihat dulu, hanya malam ini. Atau ambil kamar normal dan lihat dulu besok. Aku bagaimana?",
    },
    choices: [
      {
        id: "see_first",
        match: /\b(see|visit|lihat|dulu|first|normal|tomorrow|besok|jangan|don'?t|no|tidak|scam|tipu|careful|hati)\b/i,
        score: { safety: 2, trust: 1 },
        reply: {
          en: "See it first. Yes. No visit, no transfer — that is my rule now, because of you.",
          id: "Lihat dulu. Iya. Tidak lihat, tidak transfer — itu aturanku sekarang, karena kamu.",
        },
        next: "ending",
      },
      {
        id: "transfer_year",
        match: /\b(transfer|pay|bayar|half|setengah|cheap|murah|take|ambil|yes|iya|deal)\b/i,
        score: { safety: -2, money: -2 },
        reply: {
          en: "Transfer a year? Wait, wait. After today's admin scam... no. I cannot. If it is real, it will still be there tomorrow. I choose the normal room.",
          id: "Transfer setahun? Tunggu, tunggu. Setelah penipuan admin tadi... tidak. Aku tidak bisa. Kalau beneran, besok masih ada. Aku pilih kamar normal.",
        },
        next: "ending",
      },
    ],
    fallback: {
      en: "Half price but transfer a year tonight, no visit. Or normal room, see it first. Which one, friend?",
      id: "Setengah harga tapi transfer setahun malam ini, tanpa lihat. Atau kamar normal, lihat dulu. Yang mana?",
    },
  },
};

function createSession() {
  return {
    stage: "intro",
    lang: "en",
    score: { safety: 0, trust: 0, money: 0 },
    choices: [],
    turns: 0,
    fallbackCount: 0,
    done: false,
  };
}

function greeting(lang) {
  return lang === "id"
    ? "Halo? Ini Jono! Aku baru sampai di kota. Kamu bisa dengar aku?"
    : "Halo, hello? It's Jono! I just arrived in the city. Can you hear me?";
}

function endingText(session) {
  const { safety, trust } = session.score;
  const recapEn = session.choices.length
    ? `Today you told me: ${session.choices.join(", ")}. I remember all of it.`
    : "You stayed with me today. I remember that.";
  const recapId = session.choices.length
    ? `Hari ini kamu bilang: ${session.choices.join(", ")}. Aku ingat semuanya.`
    : "Kamu menemaniku hari ini. Aku ingat itu.";
  let verdictEn, verdictId;
  if (safety >= 4 && trust >= 3) {
    verdictEn = "Tomorrow: warehouse interview, a real room, and Bu Sari's nasi campur. My first week might actually work. Sampai jumpa, friend — see you. Call me again tomorrow?";
    verdictId = "Besok: wawancara gudang, kamar beneran, dan nasi campur Bu Sari. Minggu pertamaku mungkin berhasil. Sampai jumpa, teman. Telepon aku lagi besok ya?";
  } else if (safety >= 2) {
    verdictEn = "I still have my savings and a plan for tomorrow. That is enough for day one. Terima kasih sudah menemani — thanks for staying with me.";
    verdictId = "Tabunganku masih aman dan aku punya rencana besok. Itu cukup untuk hari pertama. Terima kasih sudah menemani.";
  } else {
    verdictEn = "Day one was scary, but I did not lose my money, and I am not alone. Tomorrow we try again, ya?";
    verdictId = "Hari pertama menakutkan, tapi uangku tidak hilang, dan aku tidak sendiri. Besok kita coba lagi, ya?";
  }
  return session.lang === "id" ? `${recapId} ${verdictId}` : `${recapEn} ${verdictEn}`;
}

/**
 * Advance the quest with one caller utterance.
 * Returns { reply, matched, done } — reply is what Jono says next.
 */
function advance(session, utterance) {
  const text = String(utterance || "").trim();
  session.lang = detectLang(text, session.lang);
  session.turns += 1;

  if (session.done) {
    return {
      reply: session.lang === "id"
        ? "Aku harus istirahat, besok wawancara. Telepon lagi ya, teman."
        : "I need to rest, interview tomorrow. Call me again, friend.",
      matched: true, done: true,
    };
  }

  // Language switch on request
  if (/\b(bahasa|indonesian|indonesia)\b/i.test(text) && !NODES[session.stage].choices.some(c => c.match.test(text))) {
    session.lang = "id";
    return { reply: `Siap, kita pakai Bahasa Indonesia. ${NODES[session.stage].ask.id}`, matched: true, done: false };
  }
  if (/\b(english|speak english)\b/i.test(text)) {
    session.lang = "en";
    return { reply: `Okay, English it is. ${NODES[session.stage].ask.en}`, matched: true, done: false };
  }

  const node = NODES[session.stage];
  // Order matters: warn_scam is listed last but is the strongest signal.
  const ordered = [...node.choices].sort((a, b) =>
    (b.id === "warn_scam") - (a.id === "warn_scam"));
  const choice = ordered.find(c => c.match.test(text));

  if (!choice) {
    session.fallbackCount += 1;
    return { reply: node.fallback[session.lang], matched: false, done: false };
  }

  session.choices.push(choice.id);
  for (const [k, v] of Object.entries(choice.score || {})) {
    session.score[k] = (session.score[k] || 0) + v;
  }
  session.stage = choice.next;

  if (session.stage === "ending") {
    session.done = true;
    return { reply: `${choice.reply[session.lang]} ${endingText(session)}`, matched: true, done: true };
  }
  return {
    reply: `${choice.reply[session.lang]} ${NODES[session.stage].ask[session.lang]}`,
    matched: true, done: false,
  };
}

function openingAsk(lang) {
  return NODES.intro.ask[lang === "id" ? "id" : "en"];
}

module.exports = { createSession, advance, greeting, openingAsk, detectLang, NODES };
