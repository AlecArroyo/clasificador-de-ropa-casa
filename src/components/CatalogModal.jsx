import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  ImagePlus,
  Loader2,
  Plus,
  Shirt,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { getOwnerTheme } from '../utils/ownerColors';

function formatKb(bytes) {
  if (!bytes) return '';
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export default function CatalogModal({
  isOpen,
  owners,
  catalog,
  catalogStats,
  onClose,
  onAddOwner,
  onDeleteOwner,
  onAddItem,
  onDeleteItem,
}) {
  const [activeTab, setActiveTab] = useState('Todas');
  const [isAddSheetOpen, setIsAddSheetOpen] = useState(false);
  const [isOwnersSheetOpen, setIsOwnersSheetOpen] = useState(false);
  const [selectedOwner, setSelectedOwner] = useState('');
  const [newOwnerName, setNewOwnerName] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [ownerError, setOwnerError] = useState('');
  const [itemError, setItemError] = useState('');

  const cameraInputRef = useRef(null);
  const galleryInputRef = useRef(null);

  useEffect(() => {
    if (owners.length > 0 && !owners.some((o) => o.name === selectedOwner)) {
      setSelectedOwner(owners[0].name);
    }
    if (activeTab !== 'Todas' && !owners.some((o) => o.name === activeTab)) {
      setActiveTab('Todas');
    }
  }, [owners, selectedOwner, activeTab]);

  if (!isOpen) return null;

  const filteredItems =
    activeTab === 'Todas'
      ? catalog
      : catalog.filter((item) => item.owner === activeTab);

  const handleCreateOwner = async (event) => {
    event.preventDefault();
    if (!newOwnerName.trim()) return;

    setIsSaving(true);
    setOwnerError('');
    try {
      const created = await onAddOwner(newOwnerName);
      setNewOwnerName('');
      if (created?.name) {
        setSelectedOwner(created.name);
      }
    } catch (error) {
      setOwnerError(error?.message || 'No se pudo agregar el dueño.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleRemoveOwner = async (owner) => {
    setOwnerError('');
    try {
      await onDeleteOwner(owner);
    } catch (error) {
      setOwnerError(error?.message || 'No se pudo eliminar el dueño.');
    }
  };

  const handleOpenAddSheet = () => {
    if (activeTab !== 'Todas') {
      setSelectedOwner(activeTab);
    } else if (!selectedOwner && owners.length > 0) {
      setSelectedOwner(owners[0].name);
    }
    setItemError('');
    setOwnerError('');
    setIsAddSheetOpen(true);
  };

  const handleFilesSelected = async (event) => {
    const files = Array.from(event.target.files || []);
    event.target.value = '';
    if (files.length === 0) return;

    setIsSaving(true);
    setItemError('');

    try {
      for (const file of files) {
        await onAddItem({ owner: selectedOwner, file });
      }
      setIsAddSheetOpen(false);
    } catch (error) {
      setItemError(error?.message || 'No se pudo guardar la imagen en el catálogo.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Catálogo de prendas y dueños"
      className="fixed inset-0 z-50 flex flex-col bg-zinc-950/95 text-white backdrop-blur-xl"
    >
      {/* Cabecera */}
      <div className="flex items-center justify-between border-b border-white/10 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-3.5">
        <div>
          <h2 className="text-lg font-bold tracking-tight">Catálogo de Referencia</h2>
          <p className="text-xs text-zinc-400">
            {owners.length} {owners.length === 1 ? 'dueño' : 'dueños'} · {catalogStats.total}{' '}
            {catalogStats.total === 1 ? 'prenda' : 'prendas'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setOwnerError('');
              setIsOwnersSheetOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-200 transition active:scale-95 hover:bg-zinc-800"
          >
            <Users className="h-3.5 w-3.5 text-emerald-400" />
            <span>Dueños</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar catálogo"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-zinc-900 text-zinc-200 transition active:scale-95 hover:bg-zinc-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Pestañas filtrables dinámicas */}
      <div className="px-4 pt-3 pb-2">
        <div className="flex gap-1.5 overflow-x-auto rounded-2xl bg-zinc-900 p-1">
          <button
            type="button"
            onClick={() => setActiveTab('Todas')}
            className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
              activeTab === 'Todas'
                ? 'bg-white text-zinc-950'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Todas ({catalogStats.total})
          </button>

          {owners.map((owner) => {
            const count = catalogStats.countsByOwner?.[owner.name] || 0;
            const isActive = activeTab === owner.name;
            const theme = getOwnerTheme(owner.name, owners);

            return (
              <button
                key={owner.id}
                type="button"
                onClick={() => setActiveTab(owner.name)}
                className={`shrink-0 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                  isActive ? theme.tabActive : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {owner.name} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {/* Cuadrícula de 2 columnas */}
      <div className="flex-1 overflow-y-auto px-4 pt-2 pb-28">
        {owners.length === 0 ? (
          <div className="mt-14 flex flex-col items-center px-6 text-center">
            <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-3xl bg-zinc-900 text-emerald-400">
              <UserPlus className="h-7 w-7" />
            </div>
            <p className="text-sm font-semibold text-zinc-100">
              Primero agrega a los dueños
            </p>
            <p className="mt-1 max-w-xs text-xs leading-relaxed text-zinc-400">
              Crea al menos 2 dueños (por ejemplo Alec y Andhy) para empezar a guardar sus
              prendas de referencia.
            </p>
            <button
              type="button"
              onClick={() => setIsOwnersSheetOpen(true)}
              className="mt-4 inline-flex items-center gap-2 rounded-2xl bg-white px-5 py-2.5 text-xs font-bold text-zinc-950 transition active:scale-95"
            >
              <UserPlus className="h-4 w-4" />
              Agregar dueño
            </button>
          </div>
        ) : filteredItems.length === 0 ? (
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
              const theme = getOwnerTheme(item.owner, owners);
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
                    className={`absolute top-2 left-2 rounded-full px-2.5 py-0.5 text-[11px] font-semibold shadow-md backdrop-blur-md ${theme.tag}`}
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

      {/* Barra inferior con botones para Agregar Dueño y Agregar Prenda */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-10 flex justify-center bg-gradient-to-t from-zinc-950 via-zinc-950/90 to-transparent px-4 pt-6 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div className="pointer-events-auto flex w-full max-w-md gap-2.5">
          <button
            type="button"
            onClick={() => {
              setOwnerError('');
              setIsOwnersSheetOpen(true);
            }}
            className="inline-flex items-center justify-center gap-2 rounded-2xl border border-white/15 bg-zinc-900 px-4 py-4 text-sm font-semibold text-white transition active:scale-[0.98] hover:bg-zinc-800"
          >
            <UserPlus className="h-4 w-4 text-emerald-400" />
            <span>Dueño</span>
          </button>

          <button
            type="button"
            onClick={handleOpenAddSheet}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-emerald-500 px-6 py-4 text-sm font-bold text-white shadow-xl shadow-emerald-500/25 transition active:scale-[0.98] hover:bg-emerald-400"
          >
            <Plus className="h-5 w-5" />
            <span>Agregar Prenda</span>
          </button>
        </div>
      </div>

      {/* Inputs de archivo ocultos */}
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

      {/* Bottom Sheet: Gestionar Dueños */}
      {isOwnersSheetOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm"
          onClick={() => !isSaving && setIsOwnersSheetOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-t-3xl border-t border-white/15 bg-zinc-900 p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-zinc-700" />

            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">Dueños de ropa</h3>
              <button
                type="button"
                disabled={isSaving}
                onClick={() => setIsOwnersSheetOpen(false)}
                className="rounded-full p-1 text-zinc-400 hover:text-white disabled:opacity-40"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateOwner} className="mt-3 flex gap-2">
              <input
                type="text"
                value={newOwnerName}
                onChange={(e) => setNewOwnerName(e.target.value)}
                placeholder="Nombre (ej. Alec, Andhy...)"
                maxLength={40}
                disabled={isSaving}
                className="min-w-0 flex-1 rounded-2xl border border-white/15 bg-zinc-950 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-emerald-400 focus:outline-none"
              />
              <button
                type="submit"
                disabled={isSaving || !newOwnerName.trim()}
                className="inline-flex items-center gap-1.5 rounded-2xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-white transition active:scale-95 disabled:opacity-40"
              >
                {isSaving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4" />
                )}
                <span>Agregar</span>
              </button>
            </form>

            {ownerError && (
              <p className="mt-2 rounded-xl bg-rose-500/15 px-3 py-2 text-xs text-rose-300">
                {ownerError}
              </p>
            )}

            <div className="mt-4 max-h-60 space-y-2 overflow-y-auto">
              {owners.length === 0 ? (
                <p className="py-4 text-center text-xs text-zinc-400">
                  No hay dueños registrados todavía.
                </p>
              ) : (
                owners.map((owner) => {
                  const count = catalogStats.countsByOwner?.[owner.name] || 0;
                  const theme = getOwnerTheme(owner.name, owners);
                  return (
                    <div
                      key={owner.id}
                      className="flex items-center justify-between rounded-2xl border border-white/10 bg-zinc-950/70 px-3.5 py-2.5"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className={`h-2.5 w-2.5 rounded-full ${theme.dot}`} />
                        <span className="text-sm font-semibold text-white">
                          {owner.name}
                        </span>
                        <span className="text-xs text-zinc-400">
                          ({count} {count === 1 ? 'prenda' : 'prendas'})
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleRemoveOwner(owner)}
                        aria-label={`Eliminar a ${owner.name}`}
                        className="rounded-full p-1.5 text-zinc-400 transition hover:bg-rose-500/20 hover:text-rose-300"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* Bottom Sheet: Agregar Prenda */}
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

            {owners.length === 0 ? (
              <div className="mt-3">
                <p className="text-xs text-zinc-300">
                  Primero crea un dueño para asignarle esta prenda:
                </p>
                <form onSubmit={handleCreateOwner} className="mt-3 flex gap-2">
                  <input
                    type="text"
                    value={newOwnerName}
                    onChange={(e) => setNewOwnerName(e.target.value)}
                    placeholder="Nombre del dueño..."
                    maxLength={40}
                    disabled={isSaving}
                    className="min-w-0 flex-1 rounded-2xl border border-white/15 bg-zinc-950 px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-emerald-400 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={isSaving || !newOwnerName.trim()}
                    className="rounded-2xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-40"
                  >
                    Crear
                  </button>
                </form>
                {ownerError && (
                  <p className="mt-2 rounded-xl bg-rose-500/15 px-3 py-2 text-xs text-rose-300">
                    {ownerError}
                  </p>
                )}
              </div>
            ) : (
              <>
                <p className="mt-1 text-xs text-zinc-400">
                  1. Elige a quién pertenece la prenda:
                </p>

                <div className="mt-3 grid grid-cols-2 gap-2.5">
                  {owners.map((owner) => {
                    const isSelected = selectedOwner === owner.name;
                    const theme = getOwnerTheme(owner.name, owners);
                    return (
                      <button
                        key={owner.id}
                        type="button"
                        disabled={isSaving}
                        onClick={() => setSelectedOwner(owner.name)}
                        className={`truncate rounded-2xl border-2 px-3 py-3 text-sm font-bold transition ${
                          isSelected
                            ? theme.chipSelected
                            : 'border-white/10 bg-zinc-800/70 text-zinc-300'
                        }`}
                      >
                        {owner.name}
                      </button>
                    );
                  })}
                </div>

                <p className="mt-4 text-xs text-zinc-400">
                  2. Captura o selecciona la foto:
                </p>

                {itemError && (
                  <p className="mt-2 rounded-xl bg-rose-500/15 px-3 py-2 text-xs text-rose-300">
                    {itemError}
                  </p>
                )}

                <div className="mt-3 grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={isSaving || !selectedOwner}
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
                    disabled={isSaving || !selectedOwner}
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
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
