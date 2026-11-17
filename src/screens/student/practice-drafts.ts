export function readPracticeDrafts(raw: string | null): Record<string, string | null> {
  try {
    const value = JSON.parse(raw || 'null');
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    return Object.fromEntries(Object.entries(value).filter(([id, answer]) => /^[a-f\d]{24}$/i.test(id) && (answer === null || typeof answer === 'string' && answer.length <= 40)).slice(-200)) as Record<string, string | null>;
  } catch { return {}; }
}
