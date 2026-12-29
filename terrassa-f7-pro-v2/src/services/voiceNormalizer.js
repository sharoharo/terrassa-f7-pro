/**
 * Normalizador puro de transcripciones STT en español (`es-ES`) — v2.4.
 * Soporta números hablados ("entra el diez por el cuatro" → "entra 10 por 4"),
 * esquemas dictados ("dos dos dos" → "2-2-2") y alias frecuentes de STT.
 */

const NUMBER_WORDS = {
  cero: '0',
  uno: '1', una: '1', primer: '1', primero: '1', primera: '1',
  dos: '2', segunda: '2', segundo: '2',
  tres: '3', tercer: '3', tercero: '3', tercera: '3',
  cuatro: '4', cuarta: '4', cuarto: '4',
  cinco: '5', seis: '6', siete: '7', ocho: '8', nueve: '9',
  diez: '10', once: '11', doce: '12', trece: '13', catorce: '14',
  quince: '15', dieciseis: '16', dieciséis: '16', diecisiete: '17',
  dieciocho: '18', diecinueve: '19', veinte: '20', veinticinco: '25', treinta: '30', noventa: '90',
};

const SPOKEN_FORMATIONS = [
  { rx: /\b(?:1|uno)\s+(?:2|dos)\s+(?:1|uno)\s+(?:2|dos)\b/g, rep: '1-2-1-2' },
  { rx: /\b(?:3|tres)\s+(?:1|uno)\s+(?:2|dos)\b/g, rep: '3-1-2' },
  { rx: /\b(?:1|uno)\s+(?:2|dos)\s+(?:3|tres)\b/g, rep: '1-2-3' },
  { rx: /\b(?:2|dos)\s+(?:3|tres)\s+(?:1|uno)\b/g, rep: '2-3-1' },
  { rx: /\b(?:3|tres)\s+(?:2|dos)\s+(?:1|uno)\b/g, rep: '3-2-1' },
  { rx: /\b(?:2|dos)\s+(?:2|dos)\s+(?:2|dos)\b/g, rep: '2-2-2' },
  { rx: /\b(?:3|tres)\s+(?:3|tres)\b/g, rep: '3-3' },
];

export function stripAccents(str) {
  return String(str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

export function normalizeVoiceText(rawText) {
  let text = String(rawText || '').trim().toLowerCase();
  if (!text) return '';

  text = text.replace(/[¿?¡!.;,]+/g, ' ').replace(/\s+/g, ' ').trim();

  // Common STT & squad aliases (cristian -> pepe #3)
  text = text
    .replace(/\b(?:terrasa|teraza|terraca)\b/g, 'terrassa')
    .replace(/\b(?:christian|cristi[aá]n)\b/g, 'pepe')
    .replace(/\ba\s*b\s*p\b/g, 'abp')
    .replace(/\bmodo\s+test\b/g, 'modo prueba')
    .replace(/\b90\s*s\b/g, '90 segundos');

  // Spoken formations before single-digit replacement
  SPOKEN_FORMATIONS.forEach(({ rx, rep }) => {
    text = text.replace(rx, rep);
  });

  // Natural dorsal phrasing in substitutions / GK commands:
  // "entra el diez por el cuatro" -> "entra 10 por 4"
  // "portero el uno" -> "portero 1"
  const numPattern = Object.keys(NUMBER_WORDS).join('|');
  text = text.replace(
    new RegExp(`\\b(entra|por|portero)\\s+(?:el\\s+|la\\s+|dorsal\\s+)?(${numPattern})\\b`, 'g'),
    (_, lead, numWord) => `${lead} ${NUMBER_WORDS[numWord] || numWord}`
  );
  text = text.replace(/\b(entra|por|portero)\s+(?:el\\s+|la\\s+|dorsal\\s+)(\d+)\b/g, '$1 $2');

  // Context-bound number words (dorsal, minuto, añade, prueba, parte, la)
  text = text.replace(
    new RegExp(`\\b(dorsal|minuto|añade|anade|suma|prueba|parte|la)\\s+(${numPattern})\\b`, 'g'),
    (_, lead, numWord) => `${lead} ${NUMBER_WORDS[numWord] || numWord}`
  );

  // Normalize "2 - 3 - 1" -> "2-3-1" and "1 - 2 - 1 - 2" -> "1-2-1-2"
  text = text.replace(
    /(\d)\s*-\s*(\d)(?:\s*-\s*(\d))?(?:\s*-\s*(\d))?/g,
    (_, a, b, c, d) => [a, b, c, d].filter(Boolean).join('-')
  );

  return text.replace(/\s+/g, ' ').trim();
}
