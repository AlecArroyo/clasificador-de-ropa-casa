import { dataUrlToBase64 } from './storageService';

const MODEL_NAME = 'gemini-decision-1';
const DIRECT_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/decisions';
const DEFAULT_PROXY_ENDPOINT = '/api/decisions';

const SYSTEM_INSTRUCTIONS =
  "Eres un clasificador visual de ropa. A continuación se muestran fotos de referencia de prendas que pertenecen a 'Alec' y prendas que pertenecen a 'Andhy'. Analiza la ÚLTIMA imagen proporcionada (capturada por la cámara en vivo) y decide a quién pertenece comparando patrones, colores, logos, texturas y corte. Si la prenda no coincide con ninguna referencia o no hay ropa clara en la imagen, elige 'Desconocido'.";

/**
 * Construye el payload exacto para Gemini Decisions API (POST /v1beta/decisions)
 * enviando referencias de Alec, referencias de Andhy y finalmente el fotograma en vivo.
 */
export function buildDecisionsPayload(catalog, liveFrameBase64) {
  const alecItems = catalog.filter((item) => item.owner === 'Alec');
  const andhyItems = catalog.filter((item) => item.owner === 'Andhy');

  const input = [];

  for (const item of alecItems) {
    input.push({ type: 'text', text: 'Referencia de Alec:' });
    input.push({
      type: 'image',
      mime_type: 'image/jpeg',
      data: item.base64 || dataUrlToBase64(item.dataUrl),
    });
  }

  for (const item of andhyItems) {
    input.push({ type: 'text', text: 'Referencia de Andhy:' });
    input.push({
      type: 'image',
      mime_type: 'image/jpeg',
      data: item.base64 || dataUrlToBase64(item.dataUrl),
    });
  }

  input.push({ type: 'text', text: 'Prenda escaneada en vivo:' });
  input.push({
    type: 'image',
    mime_type: 'image/jpeg',
    data: liveFrameBase64,
  });

  return {
    model: MODEL_NAME,
    input,
    questions: {
      owner: {
        type: 'choice',
        instructions: SYSTEM_INSTRUCTIONS,
        criteria: {
          Alec: 'La prenda escaneada en vivo pertenece a Alec porque coincide en patrones, colores, logos, texturas o corte con alguna referencia de Alec.',
          Andhy: 'La prenda escaneada en vivo pertenece a Andhy porque coincide en patrones, colores, logos, texturas o corte con alguna referencia de Andhy.',
          Desconocido:
            'La prenda escaneada en vivo no coincide con ninguna prenda de referencia de Alec ni de Andhy, o no hay una prenda claramente visible.',
        },
      },
    },
  };
}

/**
 * Normaliza la respuesta de Gemini Decisions API en { owner, probability, confidence, probabilities }.
 */
function parseDecisionResponse(data) {
  const answer = data?.answers?.owner;
  if (!answer || typeof answer.choice !== 'string') {
    throw new Error('La respuesta de Gemini Decisions API no contiene una decisión válida.');
  }

  const validChoices = ['Alec', 'Andhy', 'Desconocido'];
  const owner = validChoices.includes(answer.choice) ? answer.choice : 'Desconocido';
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

  const payload = buildDecisionsPayload(catalog, liveFrameBase64);
  const clientApiKey = import.meta.env.VITE_GEMINI_API_KEY?.trim() || '';
  const configuredEndpoint = import.meta.env.VITE_DECISIONS_ENDPOINT?.trim() || DEFAULT_PROXY_ENDPOINT;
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
        'API key de Gemini faltante o inválida. Configura GEMINI_API_KEY o VITE_GEMINI_API_KEY en tu archivo .env.'
      );
    }

    throw new Error(errorDetail);
  }

  const data = await response.json();
  return parseDecisionResponse(data);
}
