import { dataUrlToBase64 } from './storageService';

const MODEL_NAME = 'gemini-decision-1';
const DIRECT_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/decisions';
const DEFAULT_PROXY_ENDPOINT = '/api/decisions';

/**
 * Construye el payload dinámico para Gemini Decisions API (POST /v1beta/decisions)
 * agrupando las imágenes de referencia por cada dueño presente en el catálogo.
 */
export function buildDecisionsPayload(catalog, liveFrameBase64) {
  const groupedByOwner = new Map();
  for (const item of catalog) {
    if (!groupedByOwner.has(item.owner)) {
      groupedByOwner.set(item.owner, []);
    }
    groupedByOwner.get(item.owner).push(item);
  }

  const ownerNames = Array.from(groupedByOwner.keys());
  const input = [];

  for (const ownerName of ownerNames) {
    for (const item of groupedByOwner.get(ownerName)) {
      input.push({ type: 'text', text: `Referencia de ${ownerName}:` });
      input.push({
        type: 'image',
        mime_type: 'image/jpeg',
        data: item.base64 || dataUrlToBase64(item.dataUrl),
      });
    }
  }

  input.push({ type: 'text', text: 'Prenda escaneada en vivo:' });
  input.push({
    type: 'image',
    mime_type: 'image/jpeg',
    data: liveFrameBase64,
  });

  const ownerListText = ownerNames.map((n) => `'${n}'`).join(', ');
  const instructions =
    `Eres un clasificador visual de ropa. A continuación se muestran fotos de referencia de prendas que pertenecen a ${ownerListText}. ` +
    "Analiza la ÚLTIMA imagen proporcionada (capturada por la cámara en vivo) y decide a quién pertenece comparando patrones, colores, logos, texturas y corte. Si la prenda no coincide con ninguna referencia o no hay ropa clara en la imagen, elige 'Desconocido'.";

  const criteria = {};
  for (const ownerName of ownerNames) {
    criteria[ownerName] =
      `La prenda escaneada en vivo pertenece a ${ownerName} porque coincide en patrones, colores, logos, texturas o corte con alguna referencia de ${ownerName}.`;
  }
  criteria.Desconocido =
    'La prenda escaneada en vivo no coincide con ninguna prenda de referencia registrada, o no hay una prenda claramente visible.';

  return {
    payload: {
      model: MODEL_NAME,
      input,
      questions: {
        owner: {
          type: 'choice',
          instructions,
          criteria,
        },
      },
    },
    validOwners: ownerNames,
  };
}

/**
 * Normaliza la respuesta de Gemini Decisions API en { owner, probability, percentage, confidence, probabilities }.
 */
function parseDecisionResponse(data, validOwners) {
  const answer = data?.answers?.owner;
  if (!answer || typeof answer.choice !== 'string') {
    throw new Error('La respuesta de Gemini Decisions API no contiene una decisión válida.');
  }

  const owner = validOwners.includes(answer.choice) ? answer.choice : 'Desconocido';
  const probabilities = answer.probabilities || {};
  const rawProbability =
    typeof probabilities[owner] === 'number'
      ? probabilities[owner]
      : typeof answer.confidence === 'number'
        ? answer.confidence
        : 0;

  return {
    owner,
    probability: Math.max(0, Math.min(1, rawProbability)),
    percentage: Math.round(Math.max(0, Math.min(1, rawProbability)) * 100),
    confidence: typeof answer.confidence === 'number' ? answer.confidence : rawProbability,
    probabilities,
    usage: data?.usage || null,
  };
}

/**
 * Envía el fotograma capturado junto con el catálogo de referencias a Gemini Decisions API.
 */
export async function classifyGarment({ catalog, liveFrameBase64, signal }) {
  if (!catalog || catalog.length === 0) {
    throw new Error('El catálogo de referencias está vacío.');
  }

  const { payload, validOwners } = buildDecisionsPayload(catalog, liveFrameBase64);
  const clientApiKey = import.meta.env.VITE_GEMINI_API_KEY?.trim() || '';
  const configuredEndpoint =
    import.meta.env.VITE_DECISIONS_ENDPOINT?.trim() || DEFAULT_PROXY_ENDPOINT;
  const useDirect = import.meta.env.VITE_DECISIONS_DIRECT === 'true';

  const endpoint = useDirect ? DIRECT_ENDPOINT : configuredEndpoint;
  const headers = {
    'Content-Type': 'application/json',
  };

  if (clientApiKey) {
    headers['x-goog-api-key'] = clientApiKey;
  }

  const response = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
    signal,
  });

  if (!response.ok) {
    let errorDetail = `Error HTTP ${response.status}`;
    try {
      const errJson = await response.json();
      errorDetail =
        errJson?.error?.message ||
        (typeof errJson?.error === 'string' ? errJson.error : null) ||
        errorDetail;
    } catch {
      // mantener mensaje HTTP genérico si el cuerpo no es JSON
    }

    if (response.status === 401 || response.status === 403) {
      throw new Error(
        'API key de Gemini faltante o inválida. Configura GEMINI_API_KEY en Cloudflare o en tu archivo .env.'
      );
    }

    throw new Error(errorDetail);
  }

  const data = await response.json();
  return parseDecisionResponse(data, validOwners);
}
