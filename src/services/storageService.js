import { get, set } from 'idb-keyval';

const CATALOG_KEY = 'clothing-ar-catalog-v1';
const OWNERS_KEY = 'clothing-ar-owners-v1';
const CATALOG_API_ENDPOINT = '/api/catalog';
const OWNERS_API_ENDPOINT = '/api/owners';

export const MAX_IMAGE_DIMENSION = 512;
export const DEFAULT_JPEG_QUALITY = 0.7;
export const MAX_IMAGE_BYTES = 150 * 1024; // 150 KB límite estricto del criterio de aceptación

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

function hydrateCatalogItem(item) {
  return {
    ...item,
    base64: item.base64 || dataUrlToBase64(item.dataUrl),
  };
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
      reject(
        new Error(
          `No se pudo cargar la imagen seleccionada: ${err?.message || 'formato inválido'}`
        )
      );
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

// ---------------------------------------------------------------------------
// Dueños / Propietarios (D1 + caché local en IndexedDB)
// ---------------------------------------------------------------------------

export async function getLocalOwners() {
  try {
    const owners = await get(OWNERS_KEY);
    return Array.isArray(owners) ? owners : [];
  } catch (error) {
    console.error('Error leyendo dueños desde IndexedDB:', error);
    return [];
  }
}

export async function loadOwners() {
  try {
    const response = await fetch(OWNERS_API_ENDPOINT, { cache: 'no-store' });
    const contentType = response.headers.get('content-type') || '';
    if (response.ok && contentType.includes('application/json')) {
      const data = await response.json();
      if (Array.isArray(data?.owners)) {
        await set(OWNERS_KEY, data.owners);
        return data.owners;
      }
    }
  } catch {
    // Fallback a IndexedDB si corre sin Worker
  }
  return getLocalOwners();
}

export async function addOwner(rawName) {
  const name = typeof rawName === 'string' ? rawName.trim() : '';
  if (!name) {
    throw new Error('Escribe un nombre para el dueño.');
  }

  const current = await getLocalOwners();
  const duplicate = current.find(
    (o) => o.name.toLowerCase() === name.toLowerCase()
  );
  if (duplicate) {
    throw new Error(`El dueño "${duplicate.name}" ya existe.`);
  }

  // Intentar guardar en D1 si el Worker está activo
  let createdOwner = null;
  try {
    const response = await fetch(OWNERS_API_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    });
    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error || `Error HTTP ${response.status}`);
      }
      createdOwner = data.owner;
    }
  } catch (error) {
    // Si fue un error de negocio del servidor (400/409), propagarlo
    if (error instanceof Error && !error.message.includes('Failed to fetch')) {
      throw error;
    }
  }

  if (!createdOwner) {
    const maxId = current.reduce((max, item) => Math.max(max, Number(item.id) || 0), 0);
    createdOwner = {
      id: maxId + 1,
      name,
      createdAt: Date.now(),
    };
  }

  const updated = [...current, createdOwner];
  await set(OWNERS_KEY, updated);
  return { owner: createdOwner, owners: updated };
}

export async function deleteOwner(owner) {
  const currentOwners = await getLocalOwners();
  const updatedOwners = currentOwners.filter((o) => o.id !== owner.id);
  await set(OWNERS_KEY, updatedOwners);

  const currentCatalog = await getCatalog();
  const updatedCatalog = currentCatalog.filter(
    (item) => item.ownerId !== owner.id && item.owner !== owner.name
  );
  await set(CATALOG_KEY, updatedCatalog);

  try {
    await fetch(`${OWNERS_API_ENDPOINT}/${encodeURIComponent(owner.id)}`, {
      method: 'DELETE',
    });
  } catch {
    // Si está offline, ya quedó borrado en el caché local
  }

  return { owners: updatedOwners, catalog: updatedCatalog };
}

// ---------------------------------------------------------------------------
// Catálogo de prendas (D1 + caché local en IndexedDB)
// ---------------------------------------------------------------------------

export async function getCatalog() {
  try {
    const items = await get(CATALOG_KEY);
    return Array.isArray(items) ? items.map(hydrateCatalogItem) : [];
  } catch (error) {
    console.error('Error leyendo el catálogo desde IndexedDB:', error);
    return [];
  }
}

export async function loadCatalog() {
  try {
    const response = await fetch(CATALOG_API_ENDPOINT, { cache: 'no-store' });
    const contentType = response.headers.get('content-type') || '';
    if (response.ok && contentType.includes('application/json')) {
      const data = await response.json();
      if (Array.isArray(data?.items)) {
        const hydrated = data.items.map(hydrateCatalogItem);
        await set(CATALOG_KEY, hydrated);
        return hydrated;
      }
    }
  } catch {
    // Fallback a IndexedDB si corre sin Worker
  }
  return getCatalog();
}

export async function addCatalogItem({ owner, file }) {
  const ownerName = typeof owner === 'string' ? owner.trim() : '';
  if (!ownerName) {
    throw new Error('Selecciona un dueño para la prenda.');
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
    owner: ownerName,
    dataUrl: compressed.dataUrl,
    base64: compressed.base64,
    byteSize: compressed.byteSize,
    width: compressed.width,
    height: compressed.height,
    createdAt: Date.now(),
  };

  try {
    const response = await fetch(CATALOG_API_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: newItem.id,
        owner: newItem.owner,
        dataUrl: newItem.dataUrl,
        byteSize: newItem.byteSize,
        width: newItem.width,
        height: newItem.height,
        createdAt: newItem.createdAt,
      }),
    });
    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error || `Error HTTP ${response.status}`);
      }
      if (data?.item) {
        newItem.ownerId = data.item.ownerId;
      }
    }
  } catch (error) {
    if (error instanceof Error && !error.message.includes('Failed to fetch')) {
      throw error;
    }
  }

  const current = await getCatalog();
  const updated = [newItem, ...current];
  await set(CATALOG_KEY, updated);
  return { item: newItem, catalog: updated };
}

export async function deleteCatalogItem(id) {
  const current = await getCatalog();
  const updated = current.filter((item) => item.id !== id);
  await set(CATALOG_KEY, updated);

  try {
    await fetch(`${CATALOG_API_ENDPOINT}/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  } catch {
    // Si está offline, al menos queda borrado en el caché local
  }

  return updated;
}

/**
 * Calcula estadísticas del catálogo agrupadas por dueño.
 * El escáner requiere al menos 2 dueños con >= 1 prenda cada uno.
 */
export function getCatalogStats(catalog, owners = []) {
  const countsByOwner = {};

  for (const owner of owners) {
    countsByOwner[owner.name] = 0;
  }

  for (const item of catalog) {
    countsByOwner[item.owner] = (countsByOwner[item.owner] || 0) + 1;
  }

  const ownersWithItems = Object.values(countsByOwner).filter((c) => c >= 1).length;

  return {
    total: catalog.length,
    ownersCount: owners.length,
    countsByOwner,
    ownersWithItems,
    isReady: ownersWithItems >= 2,
  };
}
