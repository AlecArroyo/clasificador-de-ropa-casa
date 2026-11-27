import { useRef, useState } from 'react';
import {
  Camera,
  ImagePlus,
  Loader2,
  Plus,
  Shirt,
  Trash2,
  X,
} from 'lucide-react';

const TABS = [
  { id: 'Todas', label: 'Todas' },
  { id: 'Alec', label: 'Alec' },
  { id: 'Andhy', label: 'Andhy' },
];

function formatKb(bytes) {
  if (!bytes) return '';
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export default function CatalogModal({
  isOpen,
  catalog,
  catalogStats,
  onClose,
  onAddItem,
  onDeleteItem,
}) {
  const [activeTab, setActiveTab] = useState('Todas');
  const [isAddSheetOpen, setIsAddSheetOpen] = useState(false);
  const [selectedOwner, setSelectedOwner] = useState('Alec');
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const cameraInputRef = useRef(null);
  const galleryInputRef = useRef(null);

  if (!isOpen) return null;

  const filteredItems =
    activeTab === 'Todas'
      ? catalog
      : catalog.filter((item) => item.owner === activeTab);

  const handleOpenAddSheet = () => {
    if (activeTab === 'Alec' || activeTab === 'Andhy') {
      setSelectedOwner(activeTab);
    }
    setErrorMessage('');
    setIsAddSheetOpen(true);
  };

  const handleFilesSelected = async (event) => {
    const files = Array.from(event.target.files || []);
    event.target.value = '';
    if (files.length === 0) return;

    setIsSaving(true);
    setErrorMessage('');

    try {
      for (const file of files) {
        await onAddItem({ owner: selectedOwner, file });
      }
      setIsAddSheetOpen(false);
    } catch (error) {
      setErrorMessage(
        error?.message || 'No se pudo guardar la imagen en el catálogo.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Catálogo de prendas de referencia"
      className="fixed inset-0 z-50 flex flex-col bg-zinc-950/95 text-white backdrop-blur-xl"
    >
      {/* Cabecera */}
      <div className="flex items-center justify-between border-b border-white/10 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-3.5">
        <div>
          <h2 className="text-lg font-bold tracking-tight">Catálogo de Referencia</h2>
          <p className="text-xs text-zinc-400">
            Alec: {catalogStats.alecCount} · Andhy: {catalogStats.andhyCount}
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar catálogo"
          className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-zinc-900 text-zinc-200 transition active:scale-95 hover:bg-zinc-800"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Pestañas filtrables: Todas | Alec | Andhy */}
      <div className="px-4 pt-3 pb-2">
        <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-zinc-900 p-1">
          {TABS.map((tab) => {
            const count =
              tab.id === 'Todas'
                ? catalogStats.total
                : tab.id === 'Alec'
                  ? catalogStats.alecCount
                  : catalogStats.andhyCount;
            const isActive = activeTab === tab.id;

            const activeClasses =
              tab.id === 'Alec'
                ? 'bg-emerald-500 text-white'
                : tab.id === 'Andhy'
                  ? 'bg-blue-600 text-white'
                  : 'bg-white text-zinc-950';

            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`rounded-xl py-2 text-xs font-semibold transition ${
                  isActive ? activeClasses : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {tab.label} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {/* Cuadrícula de 2 columnas */}
      <div className="flex-1 overflow-y-auto px-4 pt-2 pb-28">
        {filteredItems.length === 0 ? (
          <div className="mt-14 flex flex-col items-center px-6 text-center">
            <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-3xl bg-zinc-900 text-zinc-500">
              <Shirt className="h-7 w-7" />
            </div>
            <p className="text-sm font-medium text-zinc-200">
              {activeTab === 'Todas'
                ? 'Aún no hay prendas guardadas'
                : `No hay prendas de ${activeTab}`}
            </p>
            <p className="mt-1 max-w-xs text-xs leading-relaxed text-zinc-400">
              Toma fotos bien iluminadas de cada prenda. Se comprimirán automáticamente a máx.
              512×512px (&le;150 KB).
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            {filteredItems.map((item) => {
              const isAlec = item.owner === 'Alec';
              return (
                <article
                  key={item.id}
                  className="group relative overflow-hidden rounded-2xl border border-white/10 bg-zinc-900"
                >
                  <div className="aspect-square w-full overflow-hidden bg-zinc-950">
                    <img
                      src={item.dataUrl}
                      alt={`Prenda de ${item.owner}`}
                      loading="lazy"
                      className="h-full w-full object-cover"
                    />
                  </div>

                  {/* Etiqueta de dueño */}
                  <span
                    className={`absolute top-2 left-2 rounded-full px-2.5 py-0.5 text-[11px] font-semibold shadow-md backdrop-blur-md ${
                      isAlec
                        ? 'bg-emerald-500/90 text-white'
                        : 'bg-blue-600/90 text-white'
                    }`}
                  >
                    {item.owner}
                  </span>

                  {/* Botón eliminar */}
                  <button
                    type="button"
                    onClick={() => onDeleteItem(item.id)}
                    aria-label={`Eliminar prenda de ${item.owner}`}
                    className="absolute top-2 right-2 flex h-8 w-8 items-center justify-center rounded-full bg-black/65 text-zinc-200 backdrop-blur-md transition active:scale-90 hover:bg-rose-600 hover:text-white"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>

                  {item.byteSize ? (
                    <span className="absolute right-2 bottom-2 rounded-md bg-black/60 px-1.5 py-0.5 text-[10px] font-medium text-zinc-300 backdrop-blur-sm">
                      {formatKb(item.byteSize)}
                    </span>
                  ) : null}
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Botón flotante grande "+ Agregar Prenda" */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-10 flex justify-center bg-gradient-to-t from-zinc-950 via-zinc-950/90 to-transparent px-4 pt-6 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <button
          type="button"
          onClick={handleOpenAddSheet}
          className="pointer-events-auto inline-flex w-full max-w-md items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-6 py-4 text-sm font-bold text-white shadow-xl shadow-emerald-500/25 transition active:scale-[0.98] hover:bg-emerald-400"
        >
          <Plus className="h-5 w-5" />
          <span>Agregar Prenda</span>
        </button>
      </div>

      {/* Inputs de archivo ocultos (cámara trasera directa y galería) */}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleFilesSelected}
        className="hidden"
      />
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handleFilesSelected}
        className="hidden"
      />

      {/* Bottom Sheet para elegir dueño (Alec / Andhy) y fuente de foto */}
      {isAddSheetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm"
          onClick={() => !isSaving && setIsAddSheetOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-t-3xl border-t border-white/15 bg-zinc-900 p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-zinc-700" />

            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">Nueva prenda de referencia</h3>
              <button
                type="button"
                disabled={isSaving}
                onClick={() => setIsAddSheetOpen(false)}
                className="rounded-full p-1 text-zinc-400 hover:text-white disabled:opacity-40"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="mt-1 text-xs text-zinc-400">
              1. Elige a quién pertenece la prenda:
            </p>

            {/* Selector binario Alec / Andhy */}
            <div className="mt-3 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={isSaving}
                onClick={() => setSelectedOwner('Alec')}
                className={`rounded-2xl border-2 py-3 text-sm font-bold transition ${
                  selectedOwner === 'Alec'
                    ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                    : 'border-white/10 bg-zinc-800/70 text-zinc-300'
                }`}
              >
                Alec
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={() => setSelectedOwner('Andhy')}
                className={`rounded-2xl border-2 py-3 text-sm font-bold transition ${
                  selectedOwner === 'Andhy'
                    ? 'border-blue-400 bg-blue-600/20 text-blue-200'
                    : 'border-white/10 bg-zinc-800/70 text-zinc-300'
                }`}
              >
                Andhy
              </button>
            </div>

            <p className="mt-4 text-xs text-zinc-400">
              2. Captura o selecciona la foto:
            </p>

            {errorMessage && (
              <p className="mt-2 rounded-xl bg-rose-500/15 px-3 py-2 text-xs text-rose-300">
                {errorMessage}
              </p>
            )}

            <div className="mt-3 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={isSaving}
                onClick={() => cameraInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-2 rounded-2xl bg-white px-4 py-3.5 text-sm font-semibold text-zinc-950 transition active:scale-95 disabled:opacity-50"
              >
                {isSaving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Camera className="h-4 w-4" />
                )}
                <span>Tomar foto</span>
              </button>

              <button
                type="button"
                disabled={isSaving}
                onClick={() => galleryInputRef.current?.click()}
                className="inline-flex items-center justify-center gap-2 rounded-2xl border border-white/15 bg-zinc-800 px-4 py-3.5 text-sm font-semibold text-white transition active:scale-95 disabled:opacity-50"
              >
                {isSaving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ImagePlus className="h-4 w-4" />
                )}
                <span>Galería</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
