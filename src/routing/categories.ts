/** Categorías de consulta del enrutador (docs/hu12-diseno-enrutamiento.md#categorías-para-evaluar). */
export const QUERY_CATEGORIES = ["depuracion", "implementacion", "pruebas", "explicacion"] as const;

export type QueryCategory = (typeof QUERY_CATEGORIES)[number];
