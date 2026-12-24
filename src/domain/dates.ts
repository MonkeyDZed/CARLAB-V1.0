/** Date du jour au format YYYY-MM-DD, heure locale (comme l'app HTML). */
export const today = (): string => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
};

/** Décale une date YYYY-MM-DD de n jours (n négatif = vers le passé). */
export const shiftDate = (date: string, days: number): string => {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

/** Veille d'une date YYYY-MM-DD. */
export const yesterday = (date: string): string => shiftDate(date, -1);
