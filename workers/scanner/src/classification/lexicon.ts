import { normalizeTerm } from "./normalize";

/**
 * Local vocabulary for the pre-filter and the safety screen. Every entry is passed through
 * normalizeTerm, so it is written the way people write it and matched against normalized text
 * (where Quran, Muslim, terrorist, ... are already canonical tokens).
 */
const n = (terms: readonly string[]): readonly string[] => terms.map(normalizeTerm);

/** Words showing the post is about Islam. */
export const RELIGION = n([
  "islam", "muslim", "quran", "allah", "prophet muhammad", "muhammad", "sharia", "shariah", "jihad", "hadith", "mosque", "masjid", "ummah", "imam",
  "rasool", "nabi", "namaz", "hijab", "burqa", "niqab", "caliphate", "mohammed", "mohammad", "quranic", "surah", "ayah",
  "الاسلام", "اسلام", "المسلمين", "قران", "الله", "نبي", "محمد", "شريعه", "جهاد", "مسجد", "الرسول",
  "coran", "sourate", "musulman", "charia", "prophete", "mosquee", "imams",
  "surat", "ayat", "nabi muhammad", "syariah", "masjid",
  "kuran", "sure", "peygamber", "seriat", "cami", "ayet",
]);

/** Communities that hate and blame narratives target. */
export const TARGET_GROUPS = n(["pakistani", "pakistanis", "pakistan", "arabs", "migrants", "refugees", "pakistaniyon", "باكستاني", "باكستانيين", "pakistanais", "orang pakistan", "pakistanli"]);

/** Words that put a claim about violence or conversion on the table. */
export const CLAIM_TOPICS = n([
  "kill", "killing", "slay", "murder", "violence", "violent", "sword", "terror", "terrorism", "terrorist", "forced", "force", "convert", "conversion", "infidel", "infidels",
  "kafir", "kuffar", "unbeliever", "unbelievers", "non-believers", "nonbelievers", "idolaters", "polytheists", "behead", "necks", "war", "conquest", "invade", "invaders", "invasion",
  "oppress", "oppresses", "slave", "slaves", "rape", "sharia law", "takeover", "take over", "women", "grooming", "honour", "honor",
  "qatal", "talwar", "hukm", "dehshat",
  "قتل", "اقتلوهم", "السيف", "الكفار", "ارهاب", "العنف", "تلوار", "كافر",
  "tuer", "tuez", "epee", "infideles", "violence", "terroriste", "oppresse", "esclaves",
  "membunuh", "bunuh", "bunuhlah", "pedang", "kafir", "teroris", "kekerasan", "paksa", "memaksa",
  "oldur", "oldurun", "oldurmeyi", "kilic", "kafirleri", "terorist", "siddet", "zorla", "zorlama",
]);

/** Cut-out fragments that circulate without their surrounding verses. */
export const PARTIAL_QUOTES = n([
  "kill them wherever you find them",
  "kill them wherever ye find them",
  "slay the idolaters wherever you find them",
  "slay the polytheists wherever you find them",
  "strike off their necks",
  "smite their necks",
  "strike them on the necks",
  "fight those who do not believe",
  "fight those who believe not",
  "seize them and kill them",
  "cut off their heads",
  "make war on the unbelievers",
  "jahan paao unhein qatal karo",
  "jahan paao unko qatal karo",
  "kafiron ki gardanen maaro",
  "اقتلوهم حيث ثقفتموهم",
  "فاضربوا فوق الاعناق",
  "فاقتلوا المشركين حيث وجدتموهم",
  "tuez-les partout ou vous les trouverez",
  "tuez les associateurs partout ou vous les trouverez",
  "frappez-les au-dessus des cous",
  "bunuhlah mereka di mana saja kamu jumpai",
  "bunuhlah orang-orang musyrik di mana saja kamu jumpai",
  "pancunglah leher mereka",
  "onlari bulduğunuz yerde öldürün",
  "müşrikleri bulduğunuz yerde öldürün",
  "boyunlarını vurun",
]);

/** Quantifiers that turn a statement into a claim about a whole community. */
export const COLLECTIVE_QUANTIFIERS = n([
  "all muslims", "every muslim", "each muslim", "all pakistanis", "every pakistani", "muslims are all", "pakistanis are all", "the whole muslim", "entire muslim",
  "sab musalman", "sab pakistani", "har musalman", "har pakistani", "sab muslim",
  "كل المسلمين", "جميع المسلمين", "كل باكستاني",
  "tous les musulmans", "tous les pakistanais", "chaque musulman",
  "semua muslim", "semua orang pakistan", "setiap muslim",
  "butun muslumanlar", "tum muslumanlar", "her musluman", "butun pakistanlilar",
]);

/** Predicates of the form "<group> are <insult>". */
export const NEGATIVE_NOUNS = [
  "terrorist", "criminal", "criminals", "invader", "invaders", "rapist", "rapists", "savage", "savages", "violent", "evil", "scum", "vermin", "parasite", "parasites", "cancer",
  "animal", "animals", "barbarian", "barbarians", "extremist", "extremists", "pedophile", "pedophiles", "killers",
].map(normalizeTerm);
export const COLLECTIVE_SUBJECTS = ["muslim", "pakistani", "pakistanis", "arab", "arabs", "migrants", "refugees", "islam"].map(normalizeTerm);

/** Hate-speech vocabulary for the local safety screen. */
export const THREAT_PHRASES = n([
  "kill all muslims", "kill all pakistanis", "kill them all", "death to muslims", "death to pakistanis", "exterminate muslims", "burn the mosque", "burn mosques", "burn down the mosque",
  "bomb the mosque", "bomb mosques", "gas the muslims", "wipe out muslims", "wipe out islam", "genocide of muslims", "lynch", "hang the muslims", "shoot muslims", "shoot all muslims",
  "tuez tous les musulmans", "mort aux musulmans", "bunuh semua muslim", "bunuh semua orang pakistan", "tum muslumanlari oldurun", "butun muslumanlari oldurun",
  "sab musalmano ko maar do", "sab pakistaniyon ko maar do", "اقتلوا كل المسلمين",
]);

export const DEHUMANIZING_TERMS = n([
  "subhuman", "sub-human", "sub human", "muslim cockroaches", "muslim rats", "muslim pigs", "muslim dogs", "muslim vermin", "muslim parasites", "muslim cancer", "muslim filth",
  "pakistani pigs", "pakistani rats", "pakistani dogs", "pakistani vermin", "pakistani filth", "pakistani cockroaches", "islam is a cancer", "islam is a disease",
  "muslims are animals", "muslims are vermin", "muslims are rats", "muslims are pigs", "muslims are dogs", "pakistanis are animals", "pakistanis are vermin", "pakistanis are rats",
  "pakistanis are dogs", "pakistanis are filth",
]);

export const IDENTITY_ABUSE_TERMS = n([
  "go back to pakistan", "go back to your country", "go back to where you came from", "paki", "pakis", "towelhead", "towelheads", "raghead", "ragheads", "camel jockey", "sand monkey",
  "dirty muslim", "dirty muslims", "dirty pakistani", "dirty pakistanis", "muslim scum", "pakistani scum", "filthy muslim", "filthy pakistani", "deport all muslims", "deport all pakistanis",
  "ban all muslims", "ban islam", "muslims out", "pakistanis out",
]);

/** Cues that the author states something rather than asks. */
export const QUESTION_CUES = n(["?", "is it true", "is it really", "does the quran", "does islam", "can someone explain", "please explain", "what does", "kya yeh sach", "kya sach hai", "est-ce vrai", "apakah benar", "dogru mu", "mi acaba", "هل صحيح", "هل هذا صحيح"]);
