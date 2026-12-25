import { mask } from './filter';
import { pick } from './rng';
import type { GameState } from './types';
import { neighbour } from './game';

const RULES: [RegExp, string[]][] = [
  [/\*{5}/, ['Please do not talk to me like that.', 'That was not kind.']],
  [/\b(hi|hey|hello|hola|namaste)\b/i, ['Hey you. How is your day?', 'Hi! I was just thinking of you.']],
  [/\b(how are you|how's it|how is it|wyd|what are you doing)\b/i, ['Tired but good. Work was a lot today.', 'Better now. What are you up to?']],
  [/\b(coffee|drink|tea)\b/i, ['Always. Come and find me on the street.', 'Only if you are buying.']],
  [/\b(party|dance|weekend)\b/i, ['The hall is open on Saturday and Sunday. Save me a dance.', 'I will be there if you are.']],
  [/\b(love|miss|like you)\b/i, ['You are sweet.', 'Say that to my face next time.']],
  [/\b(job|work|office|money|rent|save|saving)\b/i, ['Rent day comes fast. I put a bit away each week.', 'My boss moved the kettle. Chaos.']],
  [/\b(pet|dog|cat)\b/i, ['I would adopt all of them if I could.', 'Send pictures. Well, descriptions.']],
  [/\b(sorry)\b/i, ['It is all right.', 'Thank you for saying that.']],
  [/\b(bye|good night|goodnight)\b/i, ['Sleep well.', 'See you tomorrow?']],
  [/\?\s*$/, ['Good question. Ask me again over coffee.', 'I would say yes, but I am an optimist.', 'Hmm. What do you think?']],
];
const REST = ['Ha, really?', 'Tell me more.', 'I like the way you think.', 'That sounds like a good day.'];

/** Computer neighbours answer from a short list. The first message of the day warms things up a little. */
export function chat(s: GameState, id: string, raw: string): { sent: string; reply: string } | null {
  const b = s.bonds[id], n = neighbour(s, id);
  if (!b?.chatOpen || !n || !raw.trim()) return null;
  const sent = mask(raw.trim().slice(0, 200));
  const rude = sent.includes('*****');
  if (rude) b.points = Math.max(0, b.points - 5);
  else if (!b.today.chat) { b.points = Math.min(100, b.points + 2); b.today.chat = 1; }
  const rule = RULES.find(([r]) => r.test(sent));
  return { sent, reply: pick(s, rule ? rule[1] : REST) };
}
