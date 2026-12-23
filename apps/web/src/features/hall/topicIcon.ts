const FALLBACKS: Record<string, string> = {
  climate: '🌍',
  klima: '🌍',
  energy: '⚡',
  energie: '⚡',
  economy: '📈',
  wirtschaft: '📈',
  finance: '💶',
  finanz: '💶',
  social: '🤝',
  sozial: '🤝',
  migration: '🧭',
  europe: '🇪🇺',
  europa: '🇪🇺',
  security: '🛡️',
  sicherheit: '🛡️',
  defence: '🛡️',
  defense: '🛡️',
  health: '🩺',
  gesundheit: '🩺',
  education: '🎓',
  bildung: '🎓',
  work: '💼',
  arbeit: '💼',
  housing: '🏠',
  wohnen: '🏠',
  democracy: '🗳️',
  demokratie: '🗳️',
  digital: '💻',
  digitalisierung: '💻',
};

/** Liefert ein sichtbares Emoji/Zeichen für `topic.icon` (Emoji oder Icon-Name). */
export function topicGlyph(icon: string): string {
  const trimmed = icon.trim();
  if (/\p{Extended_Pictographic}/u.test(trimmed)) return trimmed;
  return FALLBACKS[trimmed.toLowerCase()] ?? '🏛️';
}
