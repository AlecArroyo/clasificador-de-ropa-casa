import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CameraOff,
  Loader2,
  RefreshCw,
  Shirt,
  Sparkles,
} from 'lucide-react';
import ResultBadge from './ResultBadge';
import { captureVideoFrame } from '../services/storageService';
import { classifyGarment } from '../services/decisionsApi';
import {
  MOTION_CONFIG,
  computeFrameDifference,
  createFrameSampler,
} from '../utils/motionDetector';
import { getOwnerTheme } from '../utils/ownerColors';

export const SCAN_STATES = {
  MOVING: 'MOVING',
  STABILIZING: 'STABILIZING',
  ANALYZING: 'ANALYZING',
  LOCKED: 'LOCKED',
};

function getReticleClasses(scanState, resultOwner, owners) {
  if (scanState === SCAN_STATES.STABILIZING || scanState === SCAN_STATES.ANALYZING) {
    return 'border-amber-400 animate-pulse shadow-[0_0_32px_rgba(251,191,36,0.28)]';
  }

  if (scanState === SCAN_STATES.LOCKED) {
    if (resultOwner && resultOwner !== 'Desconocido') {
      return getOwnerTheme(resultOwner, owners).reticleBorder;
    }
    return 'border-zinc-400/70 shadow-[0_0_24px_rgba(161,161,170,0.2)]';
  }

  return 'border-dashed border-white/40';
}

export default function CameraScanner({
  owners,
  catalog,
  catalogStats,
  isCatalogOpen,
  onOpenCatalog,
}) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const samplerRef = useRef(null);
  const prevLumaRef = useRef(null);
  const lockedLumaRef = useRef(null);
  const stableSinceRef = useRef(null);
  const stateRef = useRef(SCAN_STATES.MOVING);
  const abortControllerRef = useRef(null);
  const catalogRef = useRef(catalog);

  const [cameraStatus, setCameraStatus] = useState('initializing'); // initializing | active | error
  const [cameraError, setCameraError] = useState('');
  const [scanState, setScanState] = useState(SCAN_STATES.MOVING);
  const [result, setResult] = useState(null);
  const [apiError, setApiError] = useState('');

  // Mantener referencia actualizada del catálogo sin reiniciar el loop de cámara
  useEffect(() => {
    catalogRef.current = catalog;
    // Si cambió el catálogo mientras estaba bloqueado, resetear para re-evaluar al apuntar
    if (stateRef.current === SCAN_STATES.LOCKED) {
      stateRef.current = SCAN_STATES.MOVING;
      lockedLumaRef.current = null;
      stableSinceRef.current = null;
      setScanState(SCAN_STATES.MOVING);
      setResult(null);
    }
  }, [catalog]);

  const setMachineState = useCallback((nextState) => {
    stateRef.current = nextState;
    setScanState(nextState);
  }, []);

  const stopCamera = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }, []);

  const startCamera = useCallback(async () => {
    stopCamera();
    setCameraStatus('initializing');
    setCameraError('');

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraStatus('error');
      setCameraError(
        'Este navegador no soporta acceso a la cámara o requiere una conexión segura (HTTPS / localhost).'
      );
      return;
    }

    try {
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
      } catch {
        // Fallback a cualquier cámara disponible (por ejemplo, webcam en escritorio)
        stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        });
      }

      streamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

      setCameraStatus('active');
    } catch (error) {
      setCameraStatus('error');
      if (error?.name === 'NotAllowedError' || error?.name === 'PermissionDeniedError') {
        setCameraError(
          'Permiso de cámara denegado. Habilita el acceso a la cámara en tu navegador para iniciar el escáner AR.'
        );
      } else if (error?.name === 'NotFoundError') {
        setCameraError('No se detectó ninguna cámara disponible en este dispositivo.');
      } else {
        setCameraError(error?.message || 'No se pudo iniciar la cámara.');
      }
    }
  }, [stopCamera]);

  useEffect(() => {
    startCamera();
    return () => {
      stopCamera();
    };
  }, [startCamera, stopCamera]);

  const runClassification = useCallback(
    async (anchorLuma) => {
      const videoEl = videoRef.current;
      if (!videoEl || videoEl.readyState < 2) {
        setMachineState(SCAN_STATES.MOVING);
        return;
      }

      setMachineState(SCAN_STATES.ANALYZING);
      setApiError('');

      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        const frame = captureVideoFrame(videoEl);
        const decision = await classifyGarment({
          catalog: catalogRef.current,
          liveFrameBase64: frame.base64,
          signal: controller.signal,
        });

        if (controller.signal.aborted) return;

        lockedLumaRef.current = anchorLuma;
        setResult(decision);
        setMachineState(SCAN_STATES.LOCKED);
      } catch (error) {
        if (controller.signal.aborted) return;

        console.error('Error al clasificar prenda:', error);
        setApiError(error?.message || 'No se pudo clasificar la prenda.');
        // Bloquear sobre este frame hasta que el usuario mueva la cámara para evitar reintentos infinitos
        lockedLumaRef.current = anchorLuma;
        setResult(null);
        setMachineState(SCAN_STATES.LOCKED);
      }
    },
    [setMachineState]
  );

  // Bucle de detección de estabilidad / movimiento cada 200ms (debounce inteligente)
  useEffect(() => {
    const canScan =
      cameraStatus === 'active' && !isCatalogOpen && catalogStats.isReady;

    if (!canScan) {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
      prevLumaRef.current = null;
      stableSinceRef.current = null;
      if (stateRef.current !== SCAN_STATES.MOVING) {
        lockedLumaRef.current = null;
        setResult(null);
        setApiError('');
        setMachineState(SCAN_STATES.MOVING);
      }
      return undefined;
    }

    if (!samplerRef.current) {
      samplerRef.current = createFrameSampler(MOTION_CONFIG.sampleSize);
    }

    const intervalId = window.setInterval(() => {
      const videoEl = videoRef.current;
      const sample = samplerRef.current?.(videoEl);
      if (!sample) return;

      const prev = prevLumaRef.current;
      prevLumaRef.current = sample;

      if (!prev) return;

      const frameDelta = computeFrameDifference(prev, sample);
      const currentState = stateRef.current;
      const now = performance.now();

      // 1. Mientras está ANALYZING, si el usuario mueve bruscamente la cámara cancelamos y volvemos a MOVING
      if (currentState === SCAN_STATES.ANALYZING) {
        if (frameDelta > MOTION_CONFIG.unlockFrameDeltaThreshold) {
          if (abortControllerRef.current) {
            abortControllerRef.current.abort();
            abortControllerRef.current = null;
          }
          stableSinceRef.current = null;
          setMachineState(SCAN_STATES.MOVING);
        }
        return;
      }

      // 2. Regla crítica de ahorro: en LOCKED, 0 llamadas extra mientras la escena no cambie
      if (currentState === SCAN_STATES.LOCKED) {
        const anchorDelta = lockedLumaRef.current
          ? computeFrameDifference(lockedLumaRef.current, sample)
          : 0;

        if (
          frameDelta > MOTION_CONFIG.unlockFrameDeltaThreshold ||
          anchorDelta > MOTION_CONFIG.unlockAnchorDeltaThreshold
        ) {
          lockedLumaRef.current = null;
          stableSinceRef.current = null;
          setResult(null);
          setApiError('');
          setMachineState(SCAN_STATES.MOVING);
        }
        return;
      }

      // 3. En MOVING o STABILIZING: detectar quietud continua por 700ms
      if (frameDelta > MOTION_CONFIG.movingThreshold) {
        stableSinceRef.current = null;
        if (currentState !== SCAN_STATES.MOVING) {
          setMachineState(SCAN_STATES.MOVING);
        }
        return;
      }

      // La cámara está quieta en este tick
      if (stableSinceRef.current === null) {
        stableSinceRef.current = now;
        if (currentState !== SCAN_STATES.STABILIZING) {
          setMachineState(SCAN_STATES.STABILIZING);
        }
        return;
      }

      const elapsedStableMs = now - stableSinceRef.current;
      if (elapsedStableMs >= MOTION_CONFIG.stabilizeDurationMs) {
        stableSinceRef.current = null;
        runClassification(sample);
      } else if (currentState !== SCAN_STATES.STABILIZING) {
        setMachineState(SCAN_STATES.STABILIZING);
      }
    }, MOTION_CONFIG.intervalMs);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [
    cameraStatus,
    isCatalogOpen,
    catalogStats.isReady,
    runClassification,
    setMachineState,
  ]);

  const statusText = (() => {
    if (!catalogStats.isReady) return 'Configura tu catálogo para empezar';
    switch (scanState) {
      case SCAN_STATES.STABILIZING:
        return 'Enfocando... mantén quieto';
      case SCAN_STATES.ANALYZING:
        return 'Analizando prenda...';
      case SCAN_STATES.LOCKED:
        return apiError ? 'Mueve la cámara para reintentar' : 'Bloqueado · mueve para escanear otra';
      default:
        return 'Apunta a una prenda...';
    }
  })();

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-zinc-950 select-none">
      {/* Stream de cámara trasera a pantalla completa */}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        className={`h-full w-full object-cover transition-opacity duration-300 ${
          cameraStatus === 'active' ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Viñeta sutil para legibilidad del HUD */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/55 via-transparent to-black/65" />

      {/* HUD Superior Minimalista */}
      <header className="absolute inset-x-0 top-0 z-20 flex items-center justify-between px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-3">
        <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/40 px-3.5 py-2 text-xs font-medium text-white backdrop-blur-md">
          <span
            className={`h-2.5 w-2.5 rounded-full ${
              cameraStatus === 'active'
                ? 'bg-emerald-400 shadow-[0_0_10px_#34d399]'
                : cameraStatus === 'initializing'
                  ? 'bg-amber-400 animate-pulse'
                  : 'bg-rose-500'
            }`}
          />
          <span>
            {cameraStatus === 'active'
              ? 'Cámara activa'
              : cameraStatus === 'initializing'
                ? 'Iniciando cámara...'
                : 'Cámara inactiva'}
          </span>
        </div>

        <button
          type="button"
          onClick={onOpenCatalog}
          className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-black/40 px-4 py-2 text-xs font-semibold text-white backdrop-blur-md transition active:scale-95 hover:bg-black/60"
        >
          <Shirt className="h-4 w-4 text-emerald-300" />
          <span>Catálogo ({catalogStats.total})</span>
        </button>
      </header>

      {/* Visor Central (Retícula AR + Etiqueta Flotante / Estados) */}
      <main className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center px-6">
        {cameraStatus === 'error' ? (
          <div className="pointer-events-auto flex max-w-sm flex-col items-center rounded-3xl border border-white/15 bg-zinc-900/90 p-6 text-center backdrop-blur-lg">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-500/20 text-rose-400">
              <CameraOff className="h-6 w-6" />
            </div>
            <h2 className="text-base font-semibold text-white">No se pudo activar la cámara</h2>
            <p className="mt-2 text-sm text-zinc-300">{cameraError}</p>
            <div className="mt-5 flex w-full gap-2">
              <button
                type="button"
                onClick={startCamera}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-white px-4 py-2.5 text-sm font-semibold text-zinc-950 transition active:scale-95"
              >
                <RefreshCw className="h-4 w-4" />
                Reintentar
              </button>
              <button
                type="button"
                onClick={onOpenCatalog}
                className="inline-flex items-center justify-center rounded-2xl border border-white/20 bg-zinc-800 px-4 py-2.5 text-sm font-medium text-white transition active:scale-95"
              >
                Catálogo
              </button>
            </div>
          </div>
        ) : !catalogStats.isReady ? (
          /* Aviso amigable cuando faltan dueños o prendas de referencia */
          <div className="pointer-events-auto flex max-w-sm flex-col items-center rounded-3xl border border-white/15 bg-black/65 p-6 text-center shadow-2xl backdrop-blur-md">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/20 text-emerald-300">
              <Sparkles className="h-6 w-6" />
            </div>
            <h1 className="text-lg font-bold text-white">Prepara tu catálogo</h1>
            <p className="mt-2 text-sm leading-relaxed text-zinc-200">
              Agrega al menos <strong className="text-emerald-300">2 dueños</strong> y{' '}
              <strong className="text-blue-300">1 prenda de cada uno</strong> para activar la
              identificación automática en tiempo real.
            </p>
            {owners.length > 0 && (
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-xs font-medium text-zinc-300">
                {owners.map((owner) => {
                  const theme = getOwnerTheme(owner.name, owners);
                  const count = catalogStats.countsByOwner?.[owner.name] || 0;
                  return (
                    <span
                      key={owner.id}
                      className={`rounded-full px-3 py-1 ${theme.pillSoft}`}
                    >
                      {owner.name}: {count}
                    </span>
                  );
                })}
              </div>
            )}
            <button
              type="button"
              onClick={onOpenCatalog}
              className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-emerald-500/25 transition active:scale-95 hover:bg-emerald-400"
            >
              <Shirt className="h-4 w-4" />
              Abrir Catálogo
            </button>
          </div>
        ) : (
          /* Retícula AR activa */
          <div
            className={`relative flex aspect-square w-full max-w-[300px] items-center justify-center rounded-[2.25rem] border-[3px] transition-all duration-300 ${getReticleClasses(
              scanState,
              result?.owner,
              owners
            )}`}
          >
            {/* Esquinas decorativas estilo visor AR */}
            <span className="absolute -top-1 -left-1 h-7 w-7 rounded-tl-3xl border-t-4 border-l-4 border-white/80" />
            <span className="absolute -top-1 -right-1 h-7 w-7 rounded-tr-3xl border-t-4 border-r-4 border-white/80" />
            <span className="absolute -bottom-1 -left-1 h-7 w-7 rounded-bl-3xl border-b-4 border-l-4 border-white/80" />
            <span className="absolute -bottom-1 -right-1 h-7 w-7 rounded-br-3xl border-b-4 border-r-4 border-white/80" />

            {/* Contenido central dentro de la retícula */}
            {scanState === SCAN_STATES.ANALYZING && (
              <div className="flex flex-col items-center gap-2 rounded-2xl bg-black/60 px-5 py-3.5 text-amber-300 backdrop-blur-md">
                <Loader2 className="h-6 w-6 animate-spin" />
                <span className="text-xs font-semibold tracking-wide uppercase">
                  Analizando...
                </span>
              </div>
            )}

            {scanState === SCAN_STATES.LOCKED && result && (
              <ResultBadge result={result} owners={owners} />
            )}

            {scanState === SCAN_STATES.LOCKED && apiError && !result && (
              <div className="mx-4 flex max-w-[260px] flex-col items-center gap-2 rounded-2xl border border-amber-400/40 bg-zinc-900/90 px-4 py-3.5 text-center backdrop-blur-md">
                <AlertTriangle className="h-5 w-5 text-amber-400" />
                <p className="text-xs leading-relaxed text-zinc-200">{apiError}</p>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Pie sutil con estado de la máquina de estados */}
      <footer className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex justify-center px-4 pb-[max(1.75rem,env(safe-area-inset-bottom))]">
        <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-black/45 px-4 py-2 text-xs font-medium text-white/90 backdrop-blur-md">
          {scanState === SCAN_STATES.STABILIZING || scanState === SCAN_STATES.ANALYZING ? (
            <span className="h-2 w-2 rounded-full bg-amber-400 animate-ping" />
          ) : scanState === SCAN_STATES.LOCKED ? (
            <span
              className={`h-2 w-2 rounded-full ${
                result?.owner && result.owner !== 'Desconocido'
                  ? getOwnerTheme(result.owner, owners).dot
                  : 'bg-zinc-400'
              }`}
            />
          ) : (
            <span className="h-2 w-2 rounded-full bg-white/60" />
          )}
          <span>{statusText}</span>
        </div>
      </footer>
    </div>
  );
}
