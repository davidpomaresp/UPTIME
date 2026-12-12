import { en } from './en';
import { es } from './es';

export type Lang = 'es' | 'en';
const DICTS: Record<Lang, Record<string, string | string[]>> = { es, en };

/**
 * Translates a key. Parameters named district, resource, weather or pledge
 * are translated too. `variant` chooses among alternative phrasings.
 */
export function t(lang: Lang, key: string, params: Record<string, string | number> = {}, variant = 0): string {
  const dict = DICTS[lang];
  const raw = dict[key] ?? DICTS.es[key] ?? key;
  const text = Array.isArray(raw) ? (raw[Math.abs(variant) % raw.length] ?? key) : raw;
  return text.replace(/\{(\w+)\}/g, (_, name: string) => {
    const v = params[name];
    if (v === undefined) return `{${name}}`;
    if (name === 'district') return String(dict[`d.${v}`] ?? v);
    if (name === 'resource') return String(dict[`r.${v}`] ?? v);
    if (name === 'weather') return String(dict[`w.${v}`] ?? v);
    if (name === 'pledge' || name === 'squad') return String(dict[String(v)] ?? v);
    if (name === 'zone') return String(dict[`z.${v}`] ?? v);
    return String(v);
  });
}

export function missingKeys(): { lang: Lang; key: string }[] {
  const keys = new Set([...Object.keys(es), ...Object.keys(en)]);
  const out: { lang: Lang; key: string }[] = [];
  for (const key of keys) for (const lang of ['es', 'en'] as Lang[]) if (!(key in DICTS[lang])) out.push({ lang, key });
  return out;
}
