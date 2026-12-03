/**
 * Converts any Devanagari script (Hindi ASR output) into readable Roman Urdu
 * so spoken Urdu/Roman Urdu never renders as Devanagari Hindi in the UI.
 */
const DEVANAGARI_RE = /[\u0900-\u097F]/;

const VOWELS: Record<string, string> = {
  'अ': 'a', 'आ': 'aa', 'इ': 'i', 'ई': 'ee', 'उ': 'u', 'ऊ': 'oo',
  'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au', 'ऋ': 'ri'
};

const MATRAS: Record<string, string> = {
  'ा': 'aa', 'ि': 'i', 'ी': 'ee', 'ु': 'u', 'ू': 'oo',
  'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ृ': 'ri',
  'ॉ': 'o', 'ॅ': 'e'
};

const CONSONANTS: Record<string, string> = {
  'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'ng',
  'च': 'ch', 'छ': 'chh', 'ज': 'j', 'झ': 'jh', 'ञ': 'ny',
  'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n',
  'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n',
  'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm',
  'य': 'y', 'र': 'r', 'ल': 'l', 'व': 'w', 'श': 'sh',
  'ष': 'sh', 'स': 's', 'ह': 'h',
  'क़': 'q', 'ख़': 'kh', 'ग़': 'gh', 'ज़': 'z', 'ड़': 'r', 'ढ़': 'rh', 'फ़': 'f', 'य़': 'y'
};

const DIGITS: Record<string, string> = {
  '०': '0', '१': '1', '२': '2', '३': '3', '४': '4',
  '५': '5', '६': '6', '७': '7', '८': '8', '९': '9'
};

export function devanagariToRomanUrdu(input: string): string {
  if (!input || !DEVANAGARI_RE.test(input)) return input;

  let out = '';
  const chars = Array.from(input);
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const next = chars[i + 1];

    // Check nukta combinations (consonant + \u093C)
    if (next === '\u093C' && CONSONANTS[ch + next]) {
      const base = CONSONANTS[ch + next];
      const after = chars[i + 2];
      i++; // consume nukta
      if (after === '\u094D') {
        out += base;
        i++;
      } else if (after && MATRAS[after]) {
        out += base + MATRAS[after];
        i++;
      } else {
        out += base + 'a';
      }
      continue;
    }

    if (CONSONANTS[ch]) {
      const base = CONSONANTS[ch];
      if (next === '\u094D') {
        // Virama suppresses inherent 'a'
        out += base;
        i++;
      } else if (next && MATRAS[next]) {
        out += base + MATRAS[next];
        i++;
      } else if (!next || /[\s.,?!।]/.test(next)) {
        // Word-final schwa deletion in Urdu/Hindi
        out += base;
      } else {
        out += base + 'a';
      }
      continue;
    }

    if (VOWELS[ch]) {
      out += VOWELS[ch];
    } else if (MATRAS[ch]) {
      out += MATRAS[ch];
    } else if (ch === 'ं' || ch === 'ँ') {
      out += 'n';
    } else if (ch === 'ः') {
      out += 'h';
    } else if (ch === '।') {
      out += '.';
    } else if (DIGITS[ch]) {
      out += DIGITS[ch];
    } else if (ch !== '\u094D' && ch !== '\u093C') {
      out += ch;
    }
  }

  return out;
}
