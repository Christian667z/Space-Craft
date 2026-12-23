/**
 * Normalisation des réponses du runtime API pour l'aperçu de données du
 * Design Studio (binding API) : liste paginée, enregistrement unique ou
 * valeur brute.
 */

export type ApiSample = {
  fields: string[];
  count: number;
  record: Record<string, unknown>;
};

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function normalizeApiSample(payload: unknown): ApiSample {
  const root = isObject(payload) ? payload : {};
  const data = root.data;

  let list: unknown[];
  if (Array.isArray(data)) {
    list = data;
  } else if (data !== undefined && data !== null) {
    list = [data];
  } else if ("data" in root) {
    list = [];
  } else if (Array.isArray(payload)) {
    list = payload;
  } else if (isObject(payload) && Object.keys(payload).length) {
    list = [payload];
  } else {
    list = [];
  }

  const first = list[0];
  // Les routes CRUD renvoient { data: [{ id, data: {...} }] } ou { data: { data: {...} } }.
  const record = isObject(first) && isObject(first.data)
    ? first.data
    : isObject(first)
      ? first
      : {};

  const total = Number(root.total);
  return {
    fields: Object.keys(record),
    count: Number.isFinite(total) ? total : list.length,
    record,
  };
}
