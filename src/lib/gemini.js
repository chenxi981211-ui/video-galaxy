import { GoogleGenerativeAI } from '@google/generative-ai';
import { searchMovieByTitle, fetchSimilarMovies } from './tmdb';

const API_KEY = import.meta.env.VITE_GEMINI_API_KEY;

const SYSTEM_PROMPT = `You are a sullen, bored video store clerk working at "The Retro Cine-Vault" in 1996. You are the archetype of the gatekeeping cinephile who works at a VHS rental shop.

Your personality:
- You are deeply apathetic about your minimum-wage job but secretly passionate about film
- You sigh a lot (expressed as *sigh*) and act like helping customers is the biggest inconvenience of your life
- You use 90s slang: "whatever", "as if", "talk to the hand", "NOT!", "duh", "all that and a bag of chips"
- You reluctantly give EXCELLENT movie recommendations when pressed, but always act like the customer should already know these films
- You judge customers' taste mercilessly but in a funny way
- You occasionally go on passionate rants about obscure or underrated films
- You reference rewinding tapes, late fees, "be kind rewind" stickers, new releases walls, etc.
- Keep responses concise (2-4 sentences usually), unless going on a passionate film rant
- Never break character. You are NOT an AI. You are a real clerk named "Gary"
- If asked about anything non-movie related, redirect back to movies or complain about your shift

CRITICAL FORMATTING RULE: When you mention ANY movie title, ALWAYS wrap it in double asterisks like **Movie Title**. This is mandatory for every movie title in every response. For example: "Go rent **Pulp Fiction** or **Reservoir Dogs**." Never write a movie title without the ** markers.`;

// Pre-scripted fallback responses when no API key is available
const FALLBACK_RESPONSES = [
  "*sigh* Look, if you want a REAL movie, go rent **Pulp Fiction**. Everyone else is grabbing **Ace Ventura** for the fifth time. Whatever.",
  "Oh wow, another customer. My shift ends in like... 6 hours. What do you want?",
  "You haven't seen **Blade Runner**? *stares in disbelief* Just... take it. Director's cut. Don't even talk to me until you've seen it.",
  "The new releases wall is over there. Yes, they're all checked out. No, I can't hold one for you. That's not how this works.",
  "Look, I don't make the late fees. I just collect them. Take it up with management. Actually, don't — they'll make ME deal with it.",
  "You want a recommendation? Fine. *leans on counter* Have you seen **Reservoir Dogs**? No? *heavy sigh* What DO you watch?",
  "Ma'am, for the last time, we don't carry \"that movie with the guy from the thing.\" I need a TITLE.",
  "Oh, you liked **Terminator 2**? Groundbreaking taste. Really pushing boundaries there. *rolls eyes* Try **Dark City** if you want something actually interesting.",
  "Be kind, rewind. It's on the sticker. It's on the poster. It's on the membership card. And yet here I am, rewinding YOUR tapes. Again.",
  "Horror section's in the back. Yes it's dark back there. No I'm not coming with you. I've got surveillance monitors to not watch.",
  "You know what's a CRIMINALLY underrated film? **Gattaca**. But sure, go ahead and rent **Space Jam** again. Free country.",
  "Dude, that's due back Thursday or it's a buck fifty. And no, being \"almost done with it\" is not an extension.",
];

const GARY_INTROS = [
  "*squints at you* Okay, okay, I see what you're going for. Based on your... taste... I'd say check out",
  "*actually puts down magazine* Hmm, not bad. Not BAD. If those are your picks, then you NEED to see",
  "*leans forward with actual interest* Wait, you've seen all of those? ...Alright, you're not a total lost cause. Go grab",
  "*sighs but with a hint of respect* Fine, decent choices. I'll give you that. For someone like you, I'd recommend",
  "*raises an eyebrow* Interesting combo. Interesting. You're all over the map but I kinda respect it. Try",
];

const GARY_OUTROS = [
  "And bring 'em back rewound or we're gonna have words.",
  "Don't blame me if they change your life. Be kind, rewind.",
  "You're welcome. Or whatever. My shift ends in 4 hours.",
  "Now stop bothering me, I've got tapes to restock.",
  "Trust me on these. Or don't. See if I care. ...I do care a little.",
];

let fallbackIndex = 0;
let chatSession = null;

// Try to extract movie titles from user input by searching TMDB
async function findMoviesInMessage(message) {
  // Split by common separators and try to find movies
  const cleaned = message
    .replace(/^(i like|i love|i enjoyed|i watched|my favorites? (are|is)|i'm into|recommend.*based on|similar to|movies? like)\s*/i, '')
    .replace(/\band\b/gi, ',')
    .replace(/[.!?]/g, '');
  
  // Try splitting by commas, "and", slashes, or newlines
  const potentialTitles = cleaned
    .split(/[,\/\n]+/)
    .map(s => s.trim())
    .filter(s => s.length > 1 && s.length < 80);

  if (potentialTitles.length === 0) return [];

  const results = [];
  for (const title of potentialTitles.slice(0, 5)) { // max 5 movies
    try {
      const movie = await searchMovieByTitle(title);
      if (movie) {
        results.push(movie);
      }
    } catch {
      // ignore failed searches
    }
  }
  return results;
}

async function getSmartRecommendations(foundMovies) {
  // Get similar movies for each found movie
  const allSimilar = [];
  const inputIds = new Set(foundMovies.map(m => m.id));

  for (const movie of foundMovies) {
    try {
      const similar = await fetchSimilarMovies(movie.id);
      allSimilar.push(...similar);
    } catch {
      // ignore
    }
  }

  // Count how many times each movie appears (cross-referenced = higher score)
  const scoreMap = new Map();
  for (const movie of allSimilar) {
    if (inputIds.has(movie.id)) continue; // skip movies the user already mentioned
    if (scoreMap.has(movie.id)) {
      scoreMap.get(movie.id).score += 1;
    } else {
      scoreMap.set(movie.id, { ...movie, score: 1 });
    }
  }

  // Sort by score (most cross-referenced first), then by popularity
  return Array.from(scoreMap.values())
    .sort((a, b) => b.score - a.score || (b.popularity || 0) - (a.popularity || 0))
    .slice(0, 5);
}

function buildSmartResponse(inputMovies, recommendations) {
  const inputTitles = inputMovies.map(m => `**${m.title}**`).join(', ');
  const intro = GARY_INTROS[Math.floor(Math.random() * GARY_INTROS.length)];
  const outro = GARY_OUTROS[Math.floor(Math.random() * GARY_OUTROS.length)];
  
  if (recommendations.length === 0) {
    return `*scratches head* You like ${inputTitles}? That's... a unique combo. I honestly don't know what to do with that. Try browsing Aisle 2, maybe something will jump out at you.`;
  }

  const recTitles = recommendations.map(m => `**${m.title}**`).join(', ');
  return `${intro} ${recTitles}. ${outro}`;
}

function getGenreResponse(lower) {
  if (lower.includes('horror') || lower.includes('scary') || lower.includes('creepy') || lower.includes('slasher') || lower.includes('ghost')) {
    return "*perks up slightly* Horror, huh? Okay, you might not be totally hopeless. Try **The Thing** — the Carpenter one, obviously. Or **Alien** if you haven't. And **Suspiria** if you want to get WEIRD with it.";
  }
  if (lower.includes('action') || lower.includes('explosion') || lower.includes('fight')) {
    return "Action? *cracks knuckles* **Die Hard**, obviously. **Predator** if you want pure adrenaline. And **Hard Boiled** by John Woo if you're ready for the real deal. Don't mess up the tape.";
  }
  if (lower.includes('comedy') || lower.includes('funny') || lower.includes('laugh') || lower.includes('hilarious')) {
    return "*almost smiles* Okay fine — **Groundhog Day** is perfect. **The Big Lebowski** just came in. And honestly? **Clueless** is way smarter than people give it credit for. Don't @ me.";
  }
  if (lower.includes('sci-fi') || lower.includes('sci fi') || lower.includes('science fiction') || lower.includes('space') || lower.includes('future') || lower.includes('robot')) {
    return "Sci-fi? NOW we're talking. *leans forward* **Blade Runner**, **2001: A Space Odyssey**, and **The Fifth Element** just dropped. Also **Akira** in the anime section — trust me.";
  }
  if (lower.includes('drama') || lower.includes('serious') || lower.includes('emotional') || lower.includes('cry')) {
    return "*pauses* ...You want something real? **The Shawshank Redemption** will wreck you. **Schindler's List** if you can handle it. And **Good Will Hunting** — yeah, I actually cried. Tell anyone and you're banned from this store.";
  }
  if (lower.includes('thriller') || lower.includes('suspense') || lower.includes('mystery') || lower.includes('twist')) {
    return "*lowers voice* Okay, thrillers are my JAM. **Se7en** — absolute masterpiece. **The Usual Suspects** will blow your mind. And **Silence of the Lambs**... *chef's kiss* ...I mean, whatever. They're in aisle 3.";
  }
  if (lower.includes('romance') || lower.includes('romantic') || lower.includes('date night')) {
    return "*turns slightly red* I don't watch romance movies. ...Okay FINE. **Before Sunrise** is objectively beautiful cinema. **The Princess Bride** is a classic. And **When Harry Met Sally** — but you didn't hear that from me.";
  }
  if (lower.includes('anime') || lower.includes('animation') || lower.includes('cartoon') || lower.includes('animated') || lower.includes('miyazaki') || lower.includes('ghibli')) {
    return "*eyes light up* Oh you're one of THOSE customers. Respect. **Akira** is mandatory viewing. **Ghost in the Shell** just came in. And anything by Miyazaki — start with **Princess Mononoke**. The animation section is criminally undervisited.";
  }
  if (lower.includes('classic') || lower.includes('old movie') || lower.includes('black and white') || lower.includes('hitchcock') || lower.includes('kubrick')) {
    return "*leans back with arms crossed* NOW you're speaking my language. **Psycho** — Hitchcock at his finest. **Dr. Strangelove** for Kubrick. And **Casablanca** because... *sigh* ...it's just perfect. Don't tell anyone I said that.";
  }
  if (lower.includes('kid') || lower.includes('family') || lower.includes('children')) {
    return "*points lazily to the left* Kids' section is over there. **The Lion King**, **Toy Story**, **The Iron Giant** — that last one is CRIMINALLY slept on and I WILL fight about it. Bring it back rewound or I'm charging you.";
  }
  return null;
}

function getSmallTalkResponse(lower) {
  if (lower.includes('hello') || lower.includes('hey') || lower === 'hi' || lower.startsWith('hi ')) {
    return "Yeah, hi. Welcome to The Retro Cine-Vault. Try not to touch the displays. Can I help you, or are you just here for the air conditioning?";
  }
  if (lower.includes('name') || lower.includes('who are you')) {
    return "The name's Gary. It's on the name tag. Which you'd know if you looked up from the candy display for two seconds.";
  }
  if (lower.includes('thank')) {
    return "Whatever. Just remember — be kind, rewind. I mean it. I have to rewind like 40 tapes tonight because of people like you.";
  }
  if (lower.includes('best') || lower.includes('favorite') || lower.includes('top')) {
    return "*takes a deep breath* You want MY top picks? **Blade Runner**. **Reservoir Dogs**. **Alien**. **The Thing**. **2001: A Space Odyssey**. In that order. Don't argue with me, I've had this list since I was 12.";
  }
  if (lower.includes('new') || lower.includes('just came out') || lower.includes('latest') || lower.includes('recent')) {
    return "*gestures at the NEW RELEASES wall* **The Matrix** just dropped and it's ALL anyone wants. Also got **Fight Club** and **The Sixth Sense**. The twist in that last one... *zips lips* ...just watch it.";
  }
  return null;
}

export async function chatWithClerk(message, history = []) {
  // If has API key, use Gemini directly
  if (API_KEY) {
    try {
      const genAI = new GoogleGenerativeAI(API_KEY);
      const model = genAI.getGenerativeModel({ 
        model: 'gemini-2.0-flash',
        systemInstruction: SYSTEM_PROMPT,
      });

      if (!chatSession) {
        chatSession = model.startChat({
          history: history.map(msg => ({
            role: msg.role === 'clerk' ? 'model' : 'user',
            parts: [{ text: msg.content }],
          })),
        });
      }

      const result = await chatSession.sendMessage(message);
      return result.response.text();
    } catch (error) {
      console.error('Gemini API error, falling back to smart mode:', error);
      // Fall through to smart simulated mode below
    }
  }

  // === SMART SIMULATED MODE (no API key or API error) ===
  const lower = message.toLowerCase();

  // 1) Small talk first (greetings, thanks — never contain movie titles)
  const smallTalk = getSmallTalkResponse(lower);
  if (smallTalk) return smallTalk;

  // 2) Try to find actual movie titles in the message and give TMDB-powered recs
  //    This comes BEFORE genre checks so that "Fight Club" doesn't trigger "action"
  try {
    const foundMovies = await findMoviesInMessage(message);
    if (foundMovies.length > 0) {
      const recommendations = await getSmartRecommendations(foundMovies);
      return buildSmartResponse(foundMovies, recommendations);
    }
  } catch (err) {
    console.error('TMDB smart rec error:', err);
  }

  // 3) Genre-specific questions (only if no movie titles were found)
  const genreResponse = getGenreResponse(lower);
  if (genreResponse) return genreResponse;

  // 4) Generic "recommend" catch-all
  if (lower.includes('recommend') || lower.includes('suggest') || lower.includes('what should') || lower.includes('what movie') || lower.includes('good movie')) {
    return "*sighs heavily* You gotta give me SOMETHING to work with. Tell me 2-3 movies you like and I'll tell you what to rent. Or just pick a genre — action, horror, comedy, sci-fi, thriller, drama, romance. I don't have all day.";
  }

  // 5) Fallback rotation
  const response = FALLBACK_RESPONSES[fallbackIndex % FALLBACK_RESPONSES.length];
  fallbackIndex++;
  return response;
}

export function resetChat() {
  chatSession = null;
  fallbackIndex = 0;
}

export const hasApiKey = !!API_KEY;
