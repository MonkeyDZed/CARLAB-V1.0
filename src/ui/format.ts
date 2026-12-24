/** Montant en dinars, format français : « 12 400 DA ». */
export const fmt = (n?: number): string => Math.round(n || 0).toLocaleString("fr-FR") + " DA";

/** Nombre simple sans unité (axes de graphiques). */
export const kfmt = (v?: number): string => Math.round(v || 0).toLocaleString("fr-FR");
