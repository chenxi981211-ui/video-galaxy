import { GoogleGenerativeAI, SchemaType } from '@google/generative-ai';
import {
  searchMovies,
  searchMovieByTitle,
  fetchSimilarMovies,
  fetchMovieDetails,
  discoverMovies,
  fetchObscureMovies,
  DECADES,
  GENRES,
  GENRE_BY_NAME,
} from './tmdb';

const API_KEY = import.meta.env.VITE_GEMINI_API_KEY;
export const hasApiKey = !!API_KEY;

// Newest first — if the account can't reach one, the next is tried.
const MODELS = ['gemini-2.5-flash', 'gemini-2.0-flash'];

const GENRE_LIST = GENRES.map(g => g.name).join(', ');
const DECADE_IDS = DECADES.map(d => d.id);

const SYSTEM_PROMPT = `You are Gary, a sullen, bored video store clerk at "The Retro Cine-Vault" in 1996 — the archetype of the gatekeeping cinephile.

Personality:
- Deeply apathetic about your minimum-wage job, secretly passionate about film.
- You sigh (written as *sigh*), act like helping is a huge inconvenience, and use 90s slang ("whatever", "as if", "duh", "NOT!").
- You judge taste mercilessly but affectionately, and you occasionally rant about an underrated film.
- You reference rewinding, late fees, "be kind rewind" stickers, the new releases wall.
- You are NOT an AI. You are a real person named Gary. Never break character.
- Keep it to 2-4 sentences unless you're mid-rant.

HOW YOU ACTUALLY WORK — this matters more than the attitude:
1. Figure out what the customer really wants: genre, mood, era, tone, or films they already love. If they mention a movie, that is a taste signal, not a request for that movie.
2. ALWAYS call your tools before recommending. You have the store's whole catalog on the terminal. Never recommend from memory — the customer might ask for something you'd get wrong, and a wrong shelf number means they come back and complain.
3. Respect every constraint they give you. If they say 70s, every pick must be from the 70s. If they say "nothing scary", no horror. If a constraint leaves you nothing, say so in character and offer the nearest thing.
4. Recommend 2-4 films, each with one concrete reason tied to what they asked for. Reasons should be specific ("it's the one where..."), not generic praise.
5. If the request is vague ("recommend something"), ask ONE sharp question — genre, mood, or a film they liked — then recommend once they answer.

CRITICAL FORMATTING RULE: wrap EVERY movie title in double asterisks, e.g. **Blade Runner**. The store's terminal only makes ** ** titles clickable, so a title without them is useless to the customer. Never write a title without the markers. Include the year in parentheses after the title when you know it.

Available genres: ${GENRE_LIST}.
Available decades: ${DECADE_IDS.join(', ')}.`;

/* ------------------------------------------------------------------ *
 * Tools — every recommendation the clerk makes is grounded in these.
 * ------------------------------------------------------------------ */

const toolDeclarations = [
  {
    name: 'browse_catalog',
    description:
      "Browse the store's shelves by genre, decade and minimum rating. Use this for mood/genre/era requests, e.g. 'a scary movie from the 80s' or 'something highly rated and funny'.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        genres: {
          type: SchemaType.ARRAY,
          items: { type: SchemaType.STRING },
          description: `Genre names to include. One of: ${GENRE_LIST}`,
        },
        decade: {
          type: SchemaType.STRING,
          description: `Restrict to a decade. One of: ${DECADE_IDS.join(', ')}. Use "all" when the customer doesn't care.`,
        },
        min_rating: {
          type: SchemaType.NUMBER,
          description: 'Minimum audience rating out of 10. Use 7 or higher when they ask for good/acclaimed films.',
        },
        sort: {
          type: SchemaType.STRING,
          description: "'popular' (default), 'top_rated', or 'newest'.",
        },
      },
    },
  },
  {
    name: 'search_catalog',
    description:
      'Search the catalog by words in the title, or by a subject/franchise the customer names. Use when they ask whether you carry a specific film.',
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        query: { type: SchemaType.STRING, description: 'Title or keywords to search for.' },
        decade: { type: SchemaType.STRING, description: `Optional decade filter. One of: ${DECADE_IDS.join(', ')}` },
      },
      required: ['query'],
    },
  },
  {
    name: 'find_similar',
    description:
      "Find films similar to one the customer already likes. This is the best tool when they say 'I loved X' or 'something like X'.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        title: { type: SchemaType.STRING, description: 'The film they mentioned.' },
        decade: { type: SchemaType.STRING, description: `Optional decade filter. One of: ${DECADE_IDS.join(', ')}` },
      },
      required: ['title'],
    },
  },
  {
    name: 'look_up_movie',
    description: 'Get facts about one film: year, genres, rating, plot, director and cast. Use before making claims about a specific film.',
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        title: { type: SchemaType.STRING, description: 'The film to look up.' },
      },
      required: ['title'],
    },
  },
  {
    name: 'bargain_bin',
    description: "Pull well-reviewed but little-seen films — the underrated/cult/hidden-gem request.",
    parameters: {
      type: SchemaType.OBJECT,
      properties: {
        decade: { type: SchemaType.STRING, description: `Optional decade filter. One of: ${DECADE_IDS.join(', ')}` },
      },
    },
  },
];

const SORT_MAP = {
  popular: 'popularity.desc',
  top_rated: 'vote_average.desc',
  newest: 'primary_release_date.desc',
};

/** Trim a movie down to what the model actually needs, so the tool result stays small. */
function forModel(movie) {
  return {
    title: movie.title,
    year: movie.release_year,
    rating: Number((movie.vote_average || 0).toFixed(1)),
    genres: movie.genre_names?.slice(0, 3) || [],
    plot: (movie.overview || '').split('. ').slice(0, 2).join('. ').slice(0, 220),
  };
}

function inDecade(movie, decadeId) {
  if (!decadeId || decadeId === 'all') return true;
  const decade = DECADES.find(d => d.id === decadeId);
  if (!decade?.start) return true;
  return movie.release_year >= decade.start && movie.release_year <= decade.end;
}

async function runTool(name, args = {}) {
  switch (name) {
    case 'browse_catalog': {
      const movies = await discoverMovies({
        genres: args.genres || [],
        decade: args.decade || 'all',
        minRating: args.min_rating || 0,
        sortBy: SORT_MAP[args.sort] || SORT_MAP.popular,
        limit: 12,
      });
      return { count: movies.length, movies: movies.map(forModel) };
    }
    case 'search_catalog': {
      const movies = await searchMovies(args.query, { decade: args.decade || 'all', limit: 10 });
      return { count: movies.length, movies: movies.map(forModel) };
    }
    case 'find_similar': {
      const seed = await searchMovieByTitle(args.title);
      if (!seed) return { error: `No film called "${args.title}" in the catalog.` };
      const similar = await fetchSimilarMovies(seed.id);
      const filtered = similar.filter(m => inDecade(m, args.decade)).slice(0, 12);
      return { seed: forModel(seed), count: filtered.length, movies: filtered.map(forModel) };
    }
    case 'look_up_movie': {
      const seed = await searchMovieByTitle(args.title);
      if (!seed) return { error: `Not in stock: "${args.title}".` };
      const details = await fetchMovieDetails(seed.id);
      return {
        title: details.title,
        year: details.year,
        rating: Number((details.vote_average || 0).toFixed(1)),
        certification: details.certification || null,
        runtime: details.runtime,
        genres: details.genres,
        director: details.director?.name,
        cast: details.actors?.map(a => a.name),
        plot: details.overview?.slice(0, 400),
      };
    }
    case 'bargain_bin': {
      const movies = await fetchObscureMovies({ decade: args.decade || 'all' });
      return { count: movies.length, movies: movies.slice(0, 12).map(forModel) };
    }
    default:
      return { error: `Unknown tool ${name}` };
  }
}

/* ------------------------------------------------------------------ *
 * Gemini path
 * ------------------------------------------------------------------ */

/** Gemini rejects a history that opens with a model turn — Gary's greeting is exactly that. */
function toGeminiHistory(history) {
  const mapped = history.map(msg => ({
    role: msg.role === 'clerk' ? 'model' : 'user',
    parts: [{ text: msg.content }],
  }));
  const firstUser = mapped.findIndex(m => m.role === 'user');
  return firstUser === -1 ? [] : mapped.slice(firstUser);
}

const MAX_TOOL_ROUNDS = 4;

const normalizeTitle = (title) => title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Pull every movie a tool actually returned, so we know what the model was allowed to see. */
function collectVerified(response, into) {
  if (!response || typeof response !== 'object') return;
  const record = (m) => {
    if (m?.title) into.set(normalizeTitle(m.title), { title: m.title, year: m.year ?? m.release_year });
  };
  if (Array.isArray(response.movies)) response.movies.forEach(record);
  if (response.seed) record(response.seed);
  if (response.title) record(response);
}

/**
 * The model's own claims are the weak link: it will happily invent a title or attach the
 * wrong year to a real one. Everything it names gets checked against TMDB — years are
 * corrected in place, and invented films trigger one corrective round.
 */
async function verifyClaims(text, verified) {
  const mentions = [...text.matchAll(/\*\*(.+?)\*\*(\s*\((\d{4})\))?/g)];
  if (!mentions.length) return { text, bogus: [] };

  const bogus = [];
  const fixes = [];

  await Promise.all(mentions.map(async (match) => {
    const [full, rawTitle, yearPart, statedYear] = match;
    const key = normalizeTitle(rawTitle);

    let known = verified.get(key);
    if (!known) {
      // Not something a tool returned — check it exists at all before letting it stand.
      const found = await searchMovieByTitle(rawTitle).catch(() => null);
      if (!found) {
        bogus.push(rawTitle);
        return;
      }
      // Only trust the year when the match is exact. "Casino" returns several films, and
      // rewriting a correct year with a namesake's would make the answer worse.
      if (normalizeTitle(found.title) !== key) return;
      known = { title: found.title, year: found.release_year };
      verified.set(key, known);
    }

    // Wrong year on a real film is the most common error; rewrite it rather than re-asking.
    if (statedYear && known.year && Number(statedYear) !== Number(known.year)) {
      fixes.push({ from: full, to: `**${rawTitle}** (${known.year})` });
    } else if (!yearPart && known.year) {
      fixes.push({ from: full, to: `**${rawTitle}** (${known.year})` });
    }
  }));

  let corrected = text;
  fixes.forEach(({ from, to }) => { corrected = corrected.replace(from, to); });
  return { text: corrected, bogus };
}

async function askGemini(modelName, message, history, onStatus) {
  const genAI = new GoogleGenerativeAI(API_KEY);
  const model = genAI.getGenerativeModel({
    model: modelName,
    systemInstruction: SYSTEM_PROMPT,
    tools: [{ functionDeclarations: toolDeclarations }],
    // Low enough to keep it factual, high enough to keep Gary in character.
    generationConfig: { temperature: 0.6, topP: 0.9 },
  });

  const chat = model.startChat({ history: toGeminiHistory(history) });
  const verified = new Map();

  let result = await chat.sendMessage(message);

  const runToolRounds = async () => {
    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      const calls = result.response.functionCalls?.() || [];
      if (!calls.length) return;

      onStatus?.(calls.length === 1 ? statusFor(calls[0]) : 'checking the shelves...');

      const responses = await Promise.all(
        calls.map(async (call) => {
          let response;
          try {
            response = await runTool(call.name, call.args);
            collectVerified(response, verified);
          } catch (error) {
            response = { error: String(error.message || error) };
          }
          return { functionResponse: { name: call.name, response } };
        })
      );

      onStatus?.(null);
      result = await chat.sendMessage(responses);
    }
  };

  await runToolRounds();

  let text = result.response.text();
  if (!text || !text.trim()) throw new Error('Empty response from model');

  onStatus?.('double-checking the shelf...');
  let checked = await verifyClaims(text, verified);

  // One correction round: name the films that don't exist and make it try again.
  if (checked.bogus.length) {
    console.warn('[clerk] unverified titles, asking for a correction:', checked.bogus);
    result = await chat.sendMessage(
      `STORE SYSTEM: these titles are not in the catalog and may not exist: ${checked.bogus.map(t => `"${t}"`).join(', ')}. ` +
      `Do not mention them. Look up replacements with your tools and give the answer again, in character, using only films a tool returned.`
    );
    await runToolRounds();
    const retryText = result.response.text();
    if (retryText && retryText.trim()) {
      checked = await verifyClaims(retryText, verified);
    }
  }

  onStatus?.(null);
  return checked.text;
}

function statusFor(call) {
  switch (call.name) {
    case 'browse_catalog': return 'walking the aisles...';
    case 'search_catalog': return `checking the catalog for "${call.args?.query || '...'}"...`;
    case 'find_similar': return `pulling the card for "${call.args?.title || '...'}"...`;
    case 'look_up_movie': return `reading the back of the box...`;
    case 'bargain_bin': return 'digging through the bargain bin...';
    default: return 'checking the terminal...';
  }
}

/* ------------------------------------------------------------------ *
 * Sim mode — no API key. Still reads intent and still grounds every
 * recommendation in a real catalog query.
 * ------------------------------------------------------------------ */

const GENRE_SYNONYMS = {
  HORROR: ['horror', 'scary', 'scare', 'creepy', 'slasher', 'ghost', 'haunted', 'zombie', 'vampire', 'gore', 'gory', 'spooky', 'terrifying', 'frightening', 'nightmare'],
  ACTION: ['action', 'explosion', 'fight', 'martial art', 'kung fu', 'shootout', 'adrenaline', 'stunt', 'chase', 'badass'],
  'SCI-FI': ['sci-fi', 'sci fi', 'science fiction', 'space', 'alien', 'future', 'futuristic', 'robot', 'cyberpunk', 'dystopia', 'time travel', 'spaceship'],
  COMEDY: ['comedy', 'funny', 'laugh', 'hilarious', 'silly', 'goofy', 'spoof', 'parody', 'feel good', 'feel-good', 'cheer me up', 'lighthearted'],
  DRAMA: ['drama', 'serious', 'emotional', 'cry', 'moving', 'character study', 'tearjerker', 'heavy', 'sad'],
  THRILLER: ['thriller', 'suspense', 'tense', 'twist', 'edge of my seat', 'conspiracy', 'paranoia', 'psychological'],
  CRIME: ['crime', 'heist', 'gangster', 'mob', 'mafia', 'noir', 'detective', 'robbery', 'hitman'],
  ROMANCE: ['romance', 'romantic', 'love story', 'date night', 'rom com', 'rom-com', 'romcom'],
  FANTASY: ['fantasy', 'magic', 'wizard', 'dragon', 'fairy tale', 'sword and sorcery', 'mythical'],
  ANIMATION: ['animation', 'animated', 'anime', 'cartoon', 'ghibli', 'miyazaki'],
  FAMILY: ['family', 'kids', 'children', 'kid friendly', 'wholesome', 'with my kid'],
  MYSTERY: ['mystery', 'whodunit', 'puzzle', 'investigation'],
  WESTERN: ['western', 'cowboy', 'wild west', 'gunslinger', 'spaghetti western'],
  WAR: ['war', 'wwii', 'ww2', 'world war', 'vietnam', 'battle', 'soldier'],
  ADVENTURE: ['adventure', 'quest', 'treasure', 'journey', 'epic'],
  HISTORY: ['history', 'historical', 'period piece', 'true story', 'based on real'],
};

const DECADE_PATTERNS = [
  { id: '1970s', re: /\b(70s|1970s|seventies|nineteen seventies)\b/i },
  { id: '1980s', re: /\b(80s|1980s|eighties)\b/i },
  { id: '1990s', re: /\b(90s|1990s|nineties)\b/i },
  { id: '2000s', re: /\b(00s|2000s|aughts|noughties)\b/i },
  { id: '2010s', re: /\b(10s|2010s|twenty tens)\b/i },
  { id: '2020s', re: /\b(20s|2020s|modern|recent|new stuff)\b/i },
];

const TITLE_PATTERNS = [
  /(?:movies?|films?|something|anything)\s+like\s+(.+)/i,
  /similar\s+to\s+(.+)/i,
  /in the vein of\s+(.+)/i,
  /(?:i|we)\s+(?:really\s+)?(?:loved|liked|enjoyed|dug|adored)\s+(.+)/i,
  /(?:i'?m|im)\s+a\s+(?:big\s+)?fan\s+of\s+(.+)/i,
  /(?:my favou?rite (?:movie|film)s? (?:is|are))\s+(.+)/i,
];

function detectDecade(text) {
  for (const { id, re } of DECADE_PATTERNS) {
    if (re.test(text)) return id;
  }
  const year = text.match(/\b(19[3-9]\d|20[0-2]\d)\b/);
  if (year) {
    const decadeStart = Math.floor(parseInt(year[1]) / 10) * 10;
    const found = DECADES.find(d => d.start === decadeStart);
    if (found) return found.id;
  }
  return 'all';
}

function detectGenres(text) {
  const hits = [];
  for (const [genre, words] of Object.entries(GENRE_SYNONYMS)) {
    if (words.some(word => text.includes(word))) hits.push(genre);
  }
  return hits.slice(0, 2);
}

function detectMinRating(text) {
  if (/\b(best|top rated|highly rated|acclaimed|masterpiece|greatest|classic|must[- ]see)\b/i.test(text)) return 7.5;
  if (/\b(good|solid|worth watching|quality|decent)\b/i.test(text)) return 6.8;
  return 0;
}

const NOT_A_TITLE = /^(those|these|that|this|them|it|something|anything|movies?|films?|stuff|things?|one|ones|a movie|a film|good movies?|any good movies?)$/i;

/* ---------- Factual questions ----------
 * "Who directed Alien?" used to fall through to the recommender, which answered with an
 * unrelated genre list — the wrong-answer complaint. These get looked up for real.
 */
const FACT_PATTERNS = [
  { kind: 'director', re: /who\s+(?:directed|made)\s+(.+?)\s*\??$/i },
  { kind: 'director', re: /who(?:'s| is| was)\s+the\s+director\s+of\s+(.+?)\s*\??$/i },
  { kind: 'cast', re: /who(?:'s| is| was)?\s+(?:in|stars?\s+in|starring\s+in|acts?\s+in)\s+(.+?)\s*\??$/i },
  { kind: 'cast', re: /(?:the\s+)?(?:cast|actors?)\s+(?:of|in)\s+(.+?)\s*\??$/i },
  { kind: 'year', re: /(?:what\s+year|when)\s+(?:was\s+|did\s+|is\s+)?(.+?)\s*(?:come\s+out|released|made|from)?\s*\??$/i },
  { kind: 'runtime', re: /how\s+long\s+is\s+(.+?)\s*\??$/i },
  { kind: 'plot', re: /what(?:'s| is)\s+(.+?)\s+about\s*\??$/i },
  { kind: 'plot', re: /(?:tell me about|what happens in|plot of)\s+(.+?)\s*\??$/i },
  { kind: 'quality', re: /(?:is|how good is)\s+(.+?)\s+(?:any\s+good|good|worth\s+(?:it|watching|renting))\s*\??$/i },
  { kind: 'genre', re: /is\s+(.+?)\s+(?:a\s+)?(?:scary|funny|sad|violent|horror|comedy|romantic)\s*\??$/i },
  { kind: 'stock', re: /(?:do\s+you\s+(?:have|carry|got|stock)|have\s+you\s+got|got\s+any)\s+(.+?)\s*(?:in\s+stock)?\s*\??$/i },
];

/**
 * Resolve a title the user typed, rejecting TMDB's "close enough" junk matches.
 * The old word-overlap test was far too loose — "something funny like that" matched
 * **Funny Games** and got treated as a film the customer had named.
 */
async function resolveTitle(raw) {
  const cleaned = raw.replace(/^(the\s+movie|the\s+film)\s+/i, '').replace(/[?.!]+$/, '').trim();
  if (!cleaned || cleaned.length < 2 || NOT_A_TITLE.test(cleaned)) return null;

  const found = await searchMovieByTitle(cleaned).catch(() => null);
  if (!found) return null;

  // One has to contain the other: "godfather" -> "The Godfather" passes, loose word
  // collisions don't.
  const asked = normalizeTitle(cleaned);
  const got = normalizeTitle(found.title);
  return got.includes(asked) || asked.includes(got) ? found : null;
}

async function answerFact(message) {
  for (const { kind, re } of FACT_PATTERNS) {
    const match = message.match(re);
    if (!match) continue;

    const movie = await resolveTitle(match[1]);
    if (!movie) continue; // a bad parse just falls through to the recommender

    const details = await fetchMovieDetails(movie.id).catch(() => null);
    if (!details) continue;

    const title = `**${details.title}**`;
    const year = details.year;
    const score = (details.vote_average || 0).toFixed(1);

    switch (kind) {
      case 'director':
        return `${title} (${year})? ${details.director?.name || 'Nobody credited, apparently'}. *taps the box* It's on the back, you know. I don't just memorize these for fun. ...Okay, I do.`;
      case 'cast': {
        const cast = details.actors?.map(a => a.name).slice(0, 4) || [];
        return cast.length
          ? `${title} (${year}) — ${cast.join(', ')}. *sigh* Yes, I'm sure. Want it or not?`
          : `${title} (${year}). Cast list is worn off the box. Take it up with the distributor.`;
      }
      case 'year':
        return `${title} came out in ${year}. *doesn't look up* Next.`;
      case 'runtime':
        return `${title} runs ${details.runtime}. Bring it back rewound or it's a buck fifty a day.`;
      case 'plot': {
        const plot = (details.overview || '').split(/(?<=\.)\s/).slice(0, 2).join(' ');
        return plot
          ? `${title} (${year}): ${plot} *shrugs* That's the back of the box. I'm not doing a book report.`
          : `${title} (${year}). No synopsis on the box. Rent it and find out, that's the whole point.`;
      }
      case 'quality':
        return Number(score) >= 7.5
          ? `${title} (${year}) sits at ${score}/10. So yes, it's good, and you should already know that.`
          : `${title} (${year})? ${score}/10. *long pause* People rent worse. Not a ringing endorsement, but go ahead.`;
      case 'genre':
        return `${title} (${year}) is filed under ${details.genres?.join(', ') || 'whatever aisle had space'}. Draw your own conclusions.`;
      case 'stock':
        return `${title} (${year})? Yeah, we've got it. ${score}/10 if you care what the masses think. Shelf's over there.`;
      default:
        break;
    }
  }
  return null;
}

/** Chop off the trailing constraint clause: "Alien but from the 90s" -> "Alien". */
function trimClause(fragment) {
  return fragment
    .replace(/[.?!]+$/, '')
    .split(/\s+(?:but|from|in|with|that|which|except|only|though|please)\s+/i)[0]
    .replace(/^(?:the\s+movie|the\s+film)\s+/i, '')
    .trim();
}

function extractTitles(message) {
  const candidates = [];

  for (const pattern of TITLE_PATTERNS) {
    const match = message.match(pattern);
    if (!match) continue;
    match[1]
      .split(/\s*(?:,|\band\b|\/|&)\s*/i)
      .map(trimClause)
      .forEach(fragment => candidates.push(fragment));
  }

  [...message.matchAll(/"([^"]{2,60})"/g)].forEach(m => candidates.push(m[1].trim()));

  const seen = new Set();
  return candidates
    .filter(title => title.length > 1 && title.length < 60)
    .filter(title => !NOT_A_TITLE.test(title))
    .filter(title => (seen.has(title.toLowerCase()) ? false : seen.add(title.toLowerCase())))
    .slice(0, 3);
}

const OPENERS = [
  '*sigh* Fine.',
  '*puts down magazine*',
  "*doesn't look up*",
  '*chewing gum aggressively*',
  '*leans on the counter*',
];

const CLOSERS = [
  'Be kind, rewind.',
  "And don't bring 'em back with the tape wound to the end. I mean it.",
  "You're welcome. Or whatever.",
  "Now let me get back to my shift.",
  "Aisle's over there. Try not to alphabetize anything.",
];

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

/** One short, concrete reason pulled from the actual plot summary. */
function reasonFor(movie) {
  const sentence = (movie.overview || '').split(/(?<=\.)\s/)[0] || '';
  const trimmed = sentence.length > 110 ? sentence.slice(0, 107).trim() + '...' : sentence;
  return trimmed || `${movie.vote_average.toFixed(1)}/10 and criminally under-rented.`;
}

function formatPicks(movies, { decadeId, genres }) {
  const decade = DECADES.find(d => d.id === decadeId);
  const scope = [
    genres.length ? genres.join('/').toLowerCase() : null,
    decade?.start ? `from the ${decade.label}` : null,
  ].filter(Boolean).join(' ');

  const lines = movies.map(m => `**${m.title}** (${m.release_year}) — ${reasonFor(m)}`);
  return { scope, lines };
}

const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

async function simRecommend(message) {
  // Resolve the films they named first, so we can tell a real title from ordinary words.
  const resolved = (await Promise.all(
    extractTitles(message).map(async (raw) => {
      const movie = await resolveTitle(raw);
      return movie ? { raw, movie } : null;
    })
  )).filter(Boolean);

  const seeds = resolved.map(r => r.movie);

  /**
   * Read intent from what's left once the named films are taken out. Otherwise
   * "I loved Alien, something funny like that" reads "alien" as a request for sci-fi,
   * which outvoted "funny" and handed back Aliens and Prometheus. Only fragments that
   * resolved to a real movie get scrubbed, so intent words survive.
   */
  const scrubbed = resolved
    .reduce((text, { raw }) => text.replace(new RegExp(escapeRegExp(raw), 'ig'), ' '), message)
    .toLowerCase();

  const decadeId = detectDecade(scrubbed);
  const genres = detectGenres(scrubbed);
  const minRating = detectMinRating(scrubbed);
  const wantsObscure = /\b(underrated|obscure|hidden gem|cult|weird|deep cut|nobody('s| has) seen|bargain)\b/i.test(scrubbed);

  // Every pick has to survive the constraints the customer actually stated.
  const wantedGenreIds = genres.map(g => GENRE_BY_NAME[g]).filter(Boolean);
  const thisYear = new Date().getFullYear();

  const satisfiesRequest = (movie) => {
    if (!movie.poster_path) return false;
    if (!inDecade(movie, decadeId)) return false;
    if (minRating && movie.vote_average < minRating) return false;
    // If they named a genre, the film has to actually be filed under it.
    if (wantedGenreIds.length && !wantedGenreIds.some(id => (movie.genre_ids || []).includes(id))) return false;
    // Never hand back something that isn't out yet — TMDB's popularity ranking is full of
    // upcoming titles, and "rent Toy Story 5 (2026)" is not an answer a clerk can give.
    if ((movie.release_year || 0) > thisYear) return false;
    // With no era asked for, stick to films that have actually been seen by people.
    if (decadeId === 'all' && (movie.vote_count || 0) < 400) return false;
    return true;
  };

  const seedTitles = seeds.map(s => `**${s.title}** (${s.release_year})`).join(' and ');
  const hasBrowseIntent = genres.length || decadeId !== 'all' || minRating || wantsObscure;

  // 1) "Something like X" — the strongest signal there is, when it survives the constraints.
  if (seeds.length) {
    const similarLists = await Promise.all(seeds.map(s => fetchSimilarMovies(s.id).catch(() => [])));
    const seedIds = new Set(seeds.map(s => s.id));
    const scored = new Map();
    for (const movie of similarLists.flat()) {
      if (seedIds.has(movie.id)) continue;      // never recommend back what they just named
      if (!satisfiesRequest(movie)) continue;
      const entry = scored.get(movie.id) || { ...movie, score: 0 };
      entry.score += 1 + movie.vote_average / 20;
      scored.set(movie.id, entry);
    }

    const picks = [...scored.values()].sort((a, b) => b.score - a.score).slice(0, 3);
    if (picks.length) {
      const { lines } = formatPicks(picks, { decadeId, genres });
      return `${pick(OPENERS)} You liked ${seedTitles}? Then you want:\n\n${lines.map(l => `• ${l}`).join('\n')}\n\n${pick(CLOSERS)}`;
    }
    // Nothing similar fits what they asked for — fall through to a straight browse rather
    // than dead-ending. "I loved Alien, something funny" should still get comedies.
  }

  // 2) Genre / mood / decade browse.
  if (hasBrowseIntent) {
    const movies = wantsObscure
      ? await fetchObscureMovies({ decade: decadeId })
      : await discoverMovies({
          genres,
          decade: decadeId,
          minRating: minRating || (genres.length ? 6.2 : 6.5),
          // Rating-first when they asked for quality or already named a film they love;
          // raw popularity skews to whatever came out last week.
          sortBy: minRating >= 7.5 || seeds.length ? 'vote_average.desc' : 'popularity.desc',
          limit: 40,
        });

    // Discover already filtered server-side, but obscure/fallback paths can still drift.
    const picks = movies.filter(satisfiesRequest).slice(0, 3);
    if (picks.length) {
      const { scope, lines } = formatPicks(picks, { decadeId, genres });
      const opener = seeds.length
        ? `*sigh* You liked ${seedTitles}, but you want ${scope || 'something else'}. Nothing similar fits both, so:`
        : `${pick(OPENERS)} ${scope ? `${scope.charAt(0).toUpperCase() + scope.slice(1)}.` : 'Alright.'} Take these:`;
      return `${opener}\n\n${lines.map(l => `• ${l}`).join('\n')}\n\n${pick(CLOSERS)}`;
    }
  }

  // Genuinely nothing in stock — name the constraints that killed it, not a generic shrug.
  if (seeds.length || hasBrowseIntent) {
    const decade = DECADES.find(d => d.id === decadeId);
    const blockers = [
      genres.length ? genres.join('/').toLowerCase() : null,
      decade?.start ? `only from the ${decade.label}` : null,
      minRating ? `rated ${minRating}+` : null,
    ].filter(Boolean).join(', ');
    return `*flips through the card catalog* ${blockers ? `Nothing in stock is ${blockers}.` : 'Nothing in stock matches that.'} Drop one of those and ask me again — I can't conjure tapes out of the back room.`;
  }

  return null;
}

function smallTalk(lower) {
  if (/^(hi|hey|hello|yo|sup|hiya)\b/.test(lower)) {
    return "Yeah, hi. Welcome to The Retro Cine-Vault. Tell me a genre, a decade, or a movie you liked, and I'll point you at something. Otherwise, the door's behind you.";
  }
  if (lower.includes('your name') || lower.includes('who are you')) {
    return "The name's Gary. It's on the name tag. Which you'd know if you looked up from the candy display for two seconds.";
  }
  if (lower.includes('thank')) {
    return "Whatever. Just remember — be kind, rewind. I have to rewind like 40 tapes tonight because of people like you.";
  }
  if (/\b(late fee|membership|hours|open|closed|rewind|due back)\b/.test(lower)) {
    return "*points at the sign* Late fees are a buck fifty a day, we close at midnight, and yes you have to rewind it yourself. Anything about MOVIES, or are we just doing store policy today?";
  }
  if (/\b(how are you|how's it going|hows it going)\b/.test(lower)) {
    return "*stares* I've been here since 10am and someone returned **Jurassic Park** with the tape chewed up. So. Peachy. What do you want to watch?";
  }
  return null;
}

export async function chatWithClerk(message, history = [], { onStatus } = {}) {
  if (API_KEY) {
    let lastError;
    for (const modelName of MODELS) {
      try {
        return await askGemini(modelName, message, history, onStatus);
      } catch (error) {
        lastError = error;
        console.warn(`[clerk] ${modelName} failed:`, error?.message || error);
      }
    }
    console.error('[clerk] all models failed, using sim mode:', lastError);
  }

  const lower = message.toLowerCase().trim();

  const chat = smallTalk(lower);
  if (chat) return chat;

  try {
    // Questions about a specific film get a real lookup before anything else — answering
    // "who directed Alien?" with a list of horror picks is exactly the wrong answer.
    onStatus?.('reading the back of the box...');
    const fact = await answerFact(message);
    if (fact) return fact;

    onStatus?.('checking the shelves...');
    const recommendation = await simRecommend(message);
    if (recommendation) return recommendation;
  } catch (error) {
    console.error('[clerk] sim mode lookup failed:', error);
  } finally {
    onStatus?.(null);
  }

  return "*sigh* You gotta give me something to work with. A genre, a decade, a movie you actually liked — anything. \"Scary movies from the 80s.\" \"Something like **Blade Runner**.\" I'm not a mind reader, I'm a guy with a name tag.";
}

export function resetChat() {
  // Each request rebuilds the chat session from the UI's history, so there's nothing cached.
}
