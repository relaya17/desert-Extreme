/**
 * קריאת משתני סביבה שעובדת גם ב-Astro SSR (import.meta.env)
 * וגם ב-Netlify Functions טהורות (process.env).
 *
 * חשוב: לא להשתמש ב-`import.meta.env ?? process.env` כי ב-Node
 * import.meta.env יכול להיות אובייקט ריק ({}) שהוא truthy.
 */
export function getEnv(key, fallback) {
  const fromImportMeta = import.meta.env?.[key];
  if (fromImportMeta !== undefined && fromImportMeta !== '') {
    return fromImportMeta;
  }
  if (typeof process !== 'undefined' && process.env?.[key] !== undefined && process.env[key] !== '') {
    return process.env[key];
  }
  return fallback;
}
