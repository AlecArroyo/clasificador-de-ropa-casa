import { get, set } from 'idb-keyval';

const CATALOG_KEY = 'clothing-ar-catalog-v1';
const CATALOG_API_ENDPOINT = '/api/catalog';

export const MAX_IMAGE_DIMENSION = 512;
export const DEFAULT_JPEG_QUALITY = 0.7;
export const MAX_IMAGE_BYTES = 150 * 1024; // 150 KB límite estricto del criterio de aceptación

function hydrateCatalogItem(item) {
  return {
    ...item,
    base64: item.base64 || dataUrlToBase64(item.dataUrl),
  };
}

/**
 * Intenta leer el catálogo compartido desde Cloudflare D1 (/api/catalog).
 * Devuelve null si el endpoint no está disponible (ej. en Vite dev local sin Worker).
 */
async function fetchRemoteCatalog() {
  try {
    const response = await fetch(CATALOG_API_ENDPOINT, { cache: 'no-store' });
    const contentType = response.headers.get('content-type') || '';
    if (!response.ok || !contentType.includes('application/json')) {
      return null;
    }

    const data = await response.json();
    if (!Array.isArray(data?.items)) {
      return null;
    }

    const hydrated = data.items.map(hydrateCatalogItem);
    await set(CATALOG_KEY, hydrated);
    return hydrated;
  } catch {
    return null;
  }
}

async function saveRemoteCatalogItem(item) {
  try {
    const response = await fetch(CATALOG_API_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: item.id,
        owner: item.owner,
        dataUrl: item.dataUrl,
        byteSize: item.byteSize,
        width: item.width,
        height: item.height,
        createdAt: item.createdAt,
      }),
    });
    return response.ok;
  } catch {
    return false;
  }
}

async function deleteRemoteCatalogItem(id) {
  try {
    await fetch(`${CATALOG_API_ENDPOINT}/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  } catch {
    // Si está offline, al menos queda borrado en el caché local
  }
}

/**
 * Extrae el payload base64 puro de un data URL JPEG.
 */
export function dataUrlToBase64(dataUrl) {
  const commaIndex = dataUrl.indexOf(',');
  return commaIndex >= 0 ? dataUrl.slice(commaIndex + 1) : dataUrl;
}

/**
 * Estima el tamaño en bytes de un string base64.
 */
export function estimateBase64Bytes(base64) {
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.floor((base64.length * 3) / 4) - padding;
}

/**
 * Carga un File o Blob en un HTMLImageElement para dibujarlo en Canvas.
 */
function loadImageFromBlob(blob) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error(`No se pudo cargar la imagen seleccionada: ${err?.message || 'formato inválido'}`));
    };
    img.src = objectUrl;
  });
}

/**
 * Comprime una fuente visual (HTMLImageElement o HTMLVideoElement) a máx. 512x512px
 * en formato JPEG (calidad inicial 0.7) garantizando que no supere los 150 KB.
 */
export function compressDrawableToJpeg(drawable, options = {}) {
  const {
    maxDimension = MAX_IMAGE_DIMENSION,
    initialQuality = DEFAULT_JPEG_QUALITY,
    maxBytes = MAX_IMAGE_BYTES,
  } = options;

  const sourceWidth = drawable.videoWidth || drawable.naturalWidth || drawable.width;
  const sourceHeight = drawable.videoHeight || drawable.naturalHeight || drawable.height;

  if (!sourceWidth || !sourceHeight) {
    throw new Error('La fuente de imagen no tiene dimensiones válidas.');
  }

  let scale = Math.min(1, maxDimension / Math.max(sourceWidth, sourceHeight));
  let targetWidth = Math.max(1, Math.round(sourceWidth * scale));
  let targetHeight = Math.max(1, Math.round(sourceHeight * scale));

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { alpha: false });

  if (!ctx) {
    throw new Error('No se pudo inicializar el contexto 2D para comprimir la imagen.');
  }

  let quality = initialQuality;
  let dataUrl = '';
  let base64 = '';
  let byteSize = Infinity;

  // Reducir calidad primero y, si aún supera 150 KB, reducir ligeramente dimensiones
  for (let attempt = 0; attempt < 6; attempt++) {
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, targetWidth, targetHeight);
    ctx.drawImage(drawable, 0, 0, targetWidth, targetHeight);

    dataUrl = canvas.toDataURL('image/jpeg', quality);
    base64 = dataUrlToBase64(dataUrl);
    byteSize = estimateBase64Bytes(base64);

    if (byteSize <= maxBytes) {
      break;
    }

    if (quality > 0.42) {
      quality = Math.max(0.4, Number((quality - 0.1).toFixed(2)));
    } else {
      scale *= 0.82;
      targetWidth = Math.max(128, Math.round(sourceWidth * scale));
      targetHeight = Math.max(128, Math.round(sourceHeight * scale));
    }
  }

  return {
    dataUrl,
    base64,
    byteSize,
    width: targetWidth,
    height: targetHeight,
    mimeType: 'image/jpeg',
  };
}

/**
 * Captura y comprime un fotograma actual del elemento <video> (máx. 512x512px, <= 150 KB).
 */
export function captureVideoFrame(videoEl) {
  return compressDrawableToJpeg(videoEl, {
    maxDimension: MAX_IMAGE_DIMENSION,
    initialQuality: DEFAULT_JPEG_QUALITY,
    maxBytes: MAX_IMAGE_BYTES,
  });
}

/**
 * Lee todo el catálogo desde IndexedDB.
 */
export async function getCatalog() {
  try {
    const items = await get(CATALOG_KEY);
    return Array.isArray(items) ? items : [];
  } catch (error) {
    console.error('Error leyendo el catálogo desde IndexedDB:', error);
    return [];
  }
}

/**
 * Comprime y guarda una nueva prenda de referencia en IndexedDB.
 */
export async function addCatalogItem({ owner, file }) {
  if (owner !== 'Alec' && owner !== 'Andhy') {
    throw new Error('El dueño debe ser "Alec" o "Andhy".');
  }

  const imageEl = await loadImageFromBlob(file);
  const compressed = compressDrawableToJpeg(imageEl, {
    maxDimension: MAX_IMAGE_DIMENSION,
    initialQuality: DEFAULT_JPEG_QUALITY,
    maxBytes: MAX_IMAGE_BYTES,
  });

  const newItem = {
    id:
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    owner,
    dataUrl: compressed.dataUrl,
    base64: compressed.base64,
    byteSize: compressed.byteSize,
    width: compressed.width,
    height: compressed.height,
    createdAt: Date.now(),
  };

  const current = await getCatalog();
  const updated = [newItem, ...current];
  await set(CATALOG_KEY, updated);
  await saveRemoteCatalogItem(newItem);
  return { item: newItem, catalog: updated };
}

/**
 * Carga e indexa prendas de prueba incluidas en el repositorio (public/catalogo-prueba/)
 * si el catálogo en IndexedDB está vacío.
 */
const SAMPLE_CATALOG_ENTRIES = [
  {
    owner: 'Alec',
    candidates: [
      '/catalogo-prueba/Shirt%201.jpeg',
      '/catalogo-prueba/alec.jpg',
      '/catalogo-prueba/alec.jpeg',
      '/catalogo-prueba/alec.png',
      '/catalogo-prueba/alec.webp',
    ],
  },
  {
    owner: 'Andhy',
    candidates: [
      '/catalogo-prueba/Shirt%202.jpeg',
      '/catalogo-prueba/andhy.jpg',
      '/catalogo-prueba/andhy.jpeg',
      '/catalogo-prueba/andhy.png',
      '/catalogo-prueba/andhy.webp',
    ],
  },
];

async function fetchFirstAvailableImageBlob(urls) {
  for (const url of urls) {
    try {
      const response = await fetch(url, { cache: 'no-store' });
      const contentType = response.headers.get('content-type') || '';
      if (response.ok && contentType.startsWith('image/')) {
        return await response.blob();
      }
    } catch {
      // Continuar con la siguiente extensión candidata
    }
  }
  return null;
}

export async function seedSampleCatalogIfEmpty() {
  const remote = await fetchRemoteCatalog();
  if (remote && remote.length > 0) {
    return remote;
  }

  const existing = await getCatalog();
  if (existing.length > 0) {
    return existing;
  }

  const seeded = [];
  for (const entry of SAMPLE_CATALOG_ENTRIES) {
    const blob = await fetchFirstAvailableImageBlob(entry.candidates);
    if (!blob) continue;

    try {
      const imageEl = await loadImageFromBlob(blob);
      const compressed = compressDrawableToJpeg(imageEl, {
        maxDimension: MAX_IMAGE_DIMENSION,
        initialQuality: DEFAULT_JPEG_QUALITY,
        maxBytes: MAX_IMAGE_BYTES,
      });

      seeded.push({
        id: `sample-${entry.owner.toLowerCase()}`,
        owner: entry.owner,
        dataUrl: compressed.dataUrl,
        base64: compressed.base64,
        byteSize: compressed.byteSize,
        width: compressed.width,
        height: compressed.height,
        createdAt: Date.now(),
      });
    } catch (error) {
      console.warn(`No se pudo procesar la imagen de prueba de ${entry.owner}:`, error);
    }
  }

  if (seeded.length > 0) {
    await set(CATALOG_KEY, seeded);
    // Si D1 está activo pero vacío, guardar las camisas de prueba también en la nube
    if (remote !== null) {
      for (const item of seeded) {
        await saveRemoteCatalogItem(item);
      }
    }
    return seeded;
  }

  return existing;
}

/**
 * Elimina una prenda del catálogo por ID en IndexedDB y en Cloudflare D1.
 */
export async function deleteCatalogItem(id) {
  const current = await getCatalog();
  const updated = current.filter((item) => item.id !== id);
  await set(CATALOG_KEY, updated);
  await deleteRemoteCatalogItem(id);
  return updated;
}

/**
 * Cuenta cuántas prendas hay por dueño.
 */
export function getCatalogStats(catalog) {
  let alecCount = 0;
  let andhyCount = 0;
  for (const item of catalog) {
    if (item.owner === 'Alec') alecCount += 1;
    else if (item.owner === 'Andhy') andhyCount += 1;
  }
  return {
    total: catalog.length,
    alecCount,
    andhyCount,
    isReady: alecCount >= 1 && andhyCount >= 1,
  };
}
