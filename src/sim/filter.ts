// Hides abusive words as ***** in chat and names, including common misspellings.
// Words people use to describe themselves (such as "gay") are deliberately not listed.
const WORDS = [
  'fuck', 'fuk', 'fck', 'fcuk', 'shit', 'sht', 'bitch', 'btch', 'asshole', 'ashole', 'asshle', 'arsehole', 'bastard',
  'cunt', 'dickhead', 'motherfucker', 'slut', 'whore', 'wanker', 'faggot', 'fag', 'nigger', 'nigga', 'retard', 'tranny',
  'chutiya', 'madarchod', 'bhenchod', 'behenchod', 'bhosdike', 'gandu', 'randi',
];
/** These also match with an ending attached: "fucking", "shitty". */
const ENDINGS = '(?:s|es|ed|er|ers|ing|in|y|ty|face|head)?';
const LOOKALIKE: Record<string, string> = {
  a: '[a@4*]', i: '[i1!*]', e: '[e3*]', o: '[o0*]', u: '[u*v]', s: '[s$5]', t: '[t7+]', c: '[c(k]', g: '[g9]', b: '[b8]',
};
const body = (w: string) => [...w].map((ch) => `${LOOKALIKE[ch] ?? ch}+`).join('[\\s._-]?');
const PATTERN = new RegExp(`(?<![\\p{L}\\p{N}])(?:${WORDS.map(body).join('|')})${ENDINGS}(?![\\p{L}\\p{N}])`, 'giu');

export const mask = (text: string) => text.replace(PATTERN, '*****');
export const isClean = (text: string) => mask(text) === text;
