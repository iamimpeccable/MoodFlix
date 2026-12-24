// Turns free text ("ugh, brutal day, I just want something funny in Korean with subs") into
// a mood plus filters. Runs entirely in the browser; nothing is sent anywhere.

const MOOD_WORDS = {
  tired:     ["tired", "exhaust", "drained", "drain", "sleepy", "worn out", "wiped", "burnt out", "burned out", "burnout", "lazy", "no energy", "low energy", "fatigue", "zonked", "brain dead", "brain-dead", "long day", "rough day", "tough day", "hectic", "can't think", "cant think"],
  happy:     ["happy", "great", "good mood", "excited", "joy", "cheerful", "amazing", "awesome", "fantastic", "wonderful", "celebrat", "pumped", "feeling good", "giddy", "thrilled", "best day", "playful", "upbeat", "positive"],
  sad:       ["sad", "cry", "crying", "feeling down", "feel down", "so down", "depress", "heartbroken", "heartbreak", "breakup", "broke up", "dumped", "grief", "grieving", "gloomy", "unhappy", "hurt", "tears", "upset", "bad day", "empty", "lost someone", "numb"],
  stressed:  ["stress", "anxious", "anxiety", "overwhelm", "deadline", "pressure", "exam", "worried", "worry", "nervous", "panic", "tense", "too much", "swamped", "can't relax", "cant relax", "overthinking", "on edge", "work is", "so much work", "busy"],
  bored:     ["bored", "boring", "nothing to do", "nothing to watch", "restless", "dull", "meh", "something exciting", "gripping", "hook me", "hooked", "entertain me", "idle"],
  romantic:  ["romantic", "love", "crush", "butterflies", "date night", "in love", "flirt", "cuddle", "valentine", "boyfriend", "girlfriend", "swoon", "rom-com", "romcom", "kiss", "sweetheart", "soft"],
  adventurous: ["adventur", "epic", "explore", "journey", "action-packed", "quest", "daring", "something wild", "big world", "thrill-seek", "fantasy world", "escape", "escapis"],
  angry:     ["angry", "mad at", "furious", "annoyed", "rage", "pissed", "frustrat", "irritat", "revenge", "fed up", "hate", "betray", "unfair", "justice", "livid", "so mad", "i'm mad", "im mad", "venting", "vent"],
  lonely:    ["lonely", "alone", "homesick", "isolated", "no one", "nobody", "by myself", "miss my", "miss home", "need company", "friendless", "left out", "need a hug", "need friends"],
  nostalgic: ["nostalg", "childhood", "old days", "throwback", "reminisc", "memories", "simpler times", "high school", "school days", "good old", "retro", "90s", "80s", "2000s", "remember when", "miss the old"],
  curious:   ["curious", "make me think", "puzzle", "mystery", "clever", "interesting", "mind-blow", "mind blow", "twist", "whodunit", "smart", "learn something", "intrigu", "plot twist", "keep me guessing", "brain"]
};

// A few phrases imply more than one mood.
const PHRASE_BOOST = [
  [/\b(long|rough|tough|hard|exhausting|brutal) (day|week|month)\b/, { tired: 1, stressed: 1 }],
  [/\bbreak ?up|dumped|heartbreak/, { sad: 1.5, lonely: 0.5 }],
  [/\bjust want to (relax|chill|unwind|switch off|switch my brain off)\b/, { tired: 1.5, stressed: 1 }],
  [/\bcan'?t sleep\b/, { tired: 0.5, stressed: 1, bored: 0.5 }],
  [/\bmy (boss|manager|coworker)\b/, { stressed: 1, angry: 0.5 }],
  [/\bmiss (him|her|them|you|home|my family)\b/, { lonely: 1, sad: 0.5 }]
];

const NEGATORS = /\b(not|never|no|don't|dont|doesn't|isn't|aren't|wasn't|won't|hardly|without|n't)\b/;
const INTENSIFIERS = /\b(so|very|really|super|extremely|totally|incredibly|completely|too|absolutely|damn)\b/;

const EMPATHY = {
  tired:     "Sounds like you're wiped out. Here are comforting, easy-to-follow picks.",
  happy:     "Love that energy! Let's keep it going.",
  sad:       "I'm sorry you're hurting. These will either let it out or hold you gently.",
  stressed:  "That sounds like a lot. Let's find something light that lets your mind switch off.",
  bored:     "Boredom, solved. These hook you from episode one.",
  romantic:  "Butterflies mode. Cue the slow burns and longing looks.",
  adventurous: "Time to get out of the everyday. Big worlds ahead.",
  angry:     "That sounds frustrating. These let you channel it.",
  lonely:    "You're not alone. These have warm company and found-family comfort.",
  nostalgic: "Throwback time. Cozy, familiar-feeling stories coming up.",
  curious:   "Here are some clever, thought-provoking picks to keep you guessing."
};

const esc_re = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function scoreMoods(text) {
  const scores = {};
  Object.keys(MOOD_WORDS).forEach(m => scores[m] = 0);

  for (const [mood, words] of Object.entries(MOOD_WORDS)) {
    for (const w of words) {
      // multi-word entries and stems match at a word start; short words must be whole words
      const re = new RegExp("(?:^|[^a-z])" + esc_re(w) + (w.length <= 4 || w.includes(" ") ? "(?![a-z])" : ""), "g");
      let m;
      while ((m = re.exec(text))) {
        const before = text.slice(Math.max(0, m.index - 28), m.index + 1);
        let weight = w.includes(" ") ? 1.4 : 1;
        if (NEGATORS.test(before.split(/[.,;!?]/).pop())) weight = -1;     // "not tired"
        else if (INTENSIFIERS.test(before)) weight *= 1.5;                    // "so tired"
        scores[mood] += weight;
      }
    }
  }
  for (const [re, boosts] of PHRASE_BOOST)
    if (re.test(text)) for (const [m, v] of Object.entries(boosts)) scores[m] += v;
  return scores;
}

const CAT_RULES = [
  ["K-Drama", /\bk-?dramas?\b|korean|korea\b/],
  ["C-Drama", /\bc-?dramas?\b|chinese|mandarin|china\b/],
  ["Japanese", /japan|anime|j-?drama/],
  ["Indian", /\bhindi|bollywood|indian|tamil|telugu|tollywood/],
  ["Middle East & SE Asia", /turkish|turkey\b|\bthai|arabic|jordan/],
  ["European & Latin", /spanish|french|european|latin|spain\b|france\b/],
  ["English", /hollywood|american|british|\bus show/]
];
const AUDIO_RULES = [
  ["Hindi", /\bhindi|bollywood|indian/], ["Tamil", /\btamil/], ["Telugu", /\btelugu|tollywood/],
  ["Turkish", /turkish|turkey\b/], ["German", /german/], ["Italian", /italian/], ["Portuguese", /portuguese|brazil/],
  ["Thai", /\bthai/], ["Arabic", /arabic|jordan/], ["Danish", /danish|denmark/], ["Swedish", /swedish|sweden/], ["Norwegian", /norwegian|norway/],
  ["Spanish", /spanish|mexic/], ["French", /french|france\b/]
];
const GENRE_RULES = [
  ["Comedy",  /funny|laugh|comedy|hilarious|light-?hearted|silly|humou?r/],
  ["Romance", /rom-?com|romance|love story|romantic (drama|show|series|movie)/],
  ["Thriller", /thriller|suspens|edge of (my|the) seat|intense/],
  ["Horror",  /scary|horror|zombie|creepy|spooky/],
  ["Fantasy", /fantasy|magic|supernatural|fairy|ghost|time travel/],
  ["Mystery", /mystery|detective|whodunit|crime|murder/],
  ["Action",  /action|fight|martial|explosi/],
  ["Animation", /cartoon|animated|anime/],
  ["Reality", /reality|dating show|competition/],
  ["Slice of Life", /cozy|cosy|slice of life|healing|chill|calm|wholesome|gentle/],
  ["Drama", /tear-?jerker|emotional|deep|heavy drama|serious/]
];

function analyze(raw) {
  const text = " " + raw.toLowerCase().replace(/[“”]/g, '"').replace(/[’]/g, "'") + " ";

  // mood
  const scores = scoreMoods(text);
  const ranked = Object.entries(scores).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const moods = [];
  if (ranked.length) {
    moods.push(ranked[0][0]);
    if (ranked[1] && ranked[1][1] >= ranked[0][1] * 0.5) moods.push(ranked[1][0]);
  }

  // category
  const cats = CAT_RULES.filter(([, re]) => re.test(text)).map(([c]) => c);
  const cat = cats.length === 1 ? cats[0] : "All";

  // genres
  const genres = GENRE_RULES.filter(([, re]) => re.test(text)).map(([g]) => g);
  // "romantic" mood alone shouldn't force the Romance genre; only explicit mentions do.

  // format
  let format = "Any";
  if (/\b(movie|film|two hours|2 hours)\b/.test(text)) format = "Movie";
  else if (/\b(series|binge|episodes|season|a show|k-?dramas?|c-?dramas?)\b/.test(text)) format = "Series";

  // language mode
  let langMode = "subs";
  if (/(only|just) english|english (audio|only)|speaks? english/.test(text)) langMode = "english";
  else if (/\bdub(bed|s)?\b|in english|(can'?t|cannot|don'?t|do not|hate|too tired to) (read|use|watch with|like|want)[a-z ]{0,12}(subtitle|subs)|no subtitles|without subtitles|no subs\b/.test(text)) langMode = "dub";

  // show language (new ones only; Korean/Chinese/Japanese are handled by the category rules)
  const audio = (AUDIO_RULES.find(([, re]) => re.test(text)) || [])[0] || null;

  // food cravings
  const craving = findCraving(text);

  return { moods, scores, cat, genres, format, langMode, craving, audio };
}

// ---- cravings: match words from the food combos ----
const FOOD_STOP = new Set(["with", "fresh", "extra", "store", "bought", "simple", "plain", "light", "handmade", "warm", "iced", "cold", "hot", "sweet", "soft", "fancy", "fine", "pre-made", "made", "korean", "style", "classic", "loaded", "dark", "black", "shared", "snacks", "grab", "fruit", "green", "sparkling", "water", "juice", "tonight", "whole", "grain", "veggie", "veggies", "baked", "lighter", "brown", "unsweetened", "lean", "steamed", "air-fried", "wheat", "rice", "vegetable", "small", "handful", "grilled", "roasted", "loaded", "packed", "tea", "milk", "style", "cucumber", "berries", "fruit", "made", "lemon", "stew"]);
const FOOD_ALIASES = { ramen: "ramyeon", noodle: "noodles", noodles: "noodles", fries: "patatas", cocoa: "chocolate", boba: "bubble", dessert: "cake", cookies: "cookie", chips: "nachos" };

function findCraving(text) {
  if (!/crav|hungry|in the mood for|feel like|dying for|snack|eat|want (some|a )/.test(text)) return null;
  const words = new Set();
  TITLES.forEach(t => t.food[1].toLowerCase().split(/[^a-z]+/).forEach(w => { if (w.length >= 4 && !FOOD_STOP.has(w)) words.add(w); }));
  const toks = text.split(/[^a-z]+/).map(w => FOOD_ALIASES[w] || w);
  for (const w of toks) {
    if (words.has(w)) return w === "ramyeon" ? "ramen" : w;
    if (w.endsWith("s") && words.has(w.slice(0, -1))) return w.slice(0, -1);
  }
  return null;
}
