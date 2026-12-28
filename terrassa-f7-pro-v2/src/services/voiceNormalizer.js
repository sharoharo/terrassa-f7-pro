/**
 * Normalizador puro de transcripciones STT en español (`es-ES`).
 * Convierte números hablados, esquemas dictados ("dos dos dos" → "2-2-2") y
 * errores frecuentes de reconocimiento de voz antes de pasar al router de intenciones.
 */

const NUMBER_WORDS = {
  cero: '0',
  uno: '1', una: '1', primer: '1', primero: '1', primera: '1',
  dos: '2', segunda: '2', segundo: '2',
  tres: '3', tercer: '3', tercero: '3', tercera: '3',
  cuatro: '4', cuarta: '4', cuarto: '4',
  cinco: '5', seis: '6', siete: '7', ocho: '8', nueve: '9',
  diez: '10', once: '11', doce: '12', trece: '13', catorce: '14',
  quince: '15', veinte: '20', treinta: '30', noventa: '90',
};

const SPOKEN_FORMATIONS = [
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

  // Remove polite filler punctuation while keeping colons for "nota: ..."
  text = text.replace(/[¿?¡!.;,]+/g, ' ').replace(/\s+/g, ' ').trim();

  // Common STT aliases
  text = text
    .replace(/\b(?:terrasa|teraza|terraca)\b/g, 'terrassa')
    .replace(/\ba\s*b\s*p\b/g, 'abp')
    .replace(/\bmodo\s+test\b/g, 'modo prueba')
    .replace(/\b90\s*s\b/g, '90 segundos');

  // Spoken formations before single-digit replacement
  SPOKEN_FORMATIONS.forEach(({ rx, rep }) => {
    text = text.replace(rx, rep);
  });

  // Replace standalone number words (only when used after dorsal/minuto/prueba/parte context)
  text = text.replace(
    /\b(dorsal|minuto|añade|anade|suma|prueba|parte|la)\s+(cero|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|trece|catorce|quince|veinte|treinta|noventa)\b/g,
    (_, lead, numWord) => `${lead} ${NUMBER_WORDS[numWord] || numWord}`
  );

  // Normalize bare "uno dos tres" style leftovers with hyphens like "2 - 3 - 1"
  text = text.replace(/(\d)\s*-\s*(\d)(?:\s*-\s*(\d))?/g, (_, a, b, c) => (c ? `${a}-${b}-${c}` : `${a}-${b}`));

  return text.replace(/\s+/g, ' ').trim();
}
