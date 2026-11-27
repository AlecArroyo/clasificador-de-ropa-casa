/**
 * Detector ligero de movimiento y estabilidad basado en un <canvas> oculto de 64x64px.
 * Diseñado para ejecutarse cada ~200ms con costo de CPU mínimo y 0 dependencias externas.
 */

export const MOTION_CONFIG = {
  sampleSize: 64,
  intervalMs: 200,
  stabilizeDurationMs: 700,
  // Diferencia media de luminancia (0-255) entre frames consecutivos para considerar escena quieta
  movingThreshold: 9.5,
  // Umbral más permisivo cuando el resultado ya está LOCKED para evitar falsos desbloqueos por temblor
  unlockFrameDeltaThreshold: 15.0,
  // Umbral acumulado contra el frame de referencia bloqueado (detecta paneos lentos a otra prenda)
  unlockAnchorDeltaThreshold: 22.0,
};

/**
 * Crea un muestreador reutilizable de fotogramas en escala de grises de 64x64px.
 */
export function createFrameSampler(sampleSize = MOTION_CONFIG.sampleSize) {
  const canvas = document.createElement('canvas');
  canvas.width = sampleSize;
  canvas.height = sampleSize;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  return function sampleVideoLuma(videoEl) {
    if (!ctx || !videoEl || videoEl.readyState < 2 || !videoEl.videoWidth || !videoEl.videoHeight) {
      return null;
    }

    // Recortar la región central cuadrada (donde apunta la retícula AR)
    const minSide = Math.min(videoEl.videoWidth, videoEl.videoHeight);
    const cropSize = Math.round(minSide * 0.72);
    const sx = Math.round((videoEl.videoWidth - cropSize) / 2);
    const sy = Math.round((videoEl.videoHeight - cropSize) / 2);

    ctx.drawImage(videoEl, sx, sy, cropSize, cropSize, 0, 0, sampleSize, sampleSize);
    const { data } = ctx.getImageData(0, 0, sampleSize, sampleSize);

    const pixelCount = sampleSize * sampleSize;
    const luma = new Uint8Array(pixelCount);

    // Conversión rápida RGB -> luminancia aproximada (Rec. 601)
    for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
      luma[p] = (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8;
    }

    return luma;
  };
}

/**
 * Calcula la diferencia media absoluta de luminancia (0 - 255) entre dos buffers.
 */
export function computeFrameDifference(prevLuma, currLuma) {
  if (!prevLuma || !currLuma || prevLuma.length !== currLuma.length) {
    return 255;
  }

  let totalDiff = 0;
  for (let i = 0; i < currLuma.length; i += 1) {
    totalDiff += Math.abs(currLuma[i] - prevLuma[i]);
  }

  return totalDiff / currLuma.length;
}
