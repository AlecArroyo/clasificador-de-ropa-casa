import { useCallback, useEffect, useMemo, useState } from 'react';
import CameraScanner from './components/CameraScanner';
import CatalogModal from './components/CatalogModal';
import {
  addCatalogItem,
  addOwner,
  deleteCatalogItem,
  deleteOwner,
  getCatalogStats,
  loadCatalog,
  loadOwners,
} from './services/storageService';

export default function App() {
  const [owners, setOwners] = useState([]);
  const [catalog, setCatalog] = useState([]);
  const [isLoaded, setIsLoaded] = useState(false);
  const [isCatalogOpen, setIsCatalogOpen] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([loadOwners(), loadCatalog()]).then(([loadedOwners, loadedCatalog]) => {
      if (active) {
        setOwners(loadedOwners);
        setCatalog(loadedCatalog);
        setIsLoaded(true);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const catalogStats = useMemo(
    () => getCatalogStats(catalog, owners),
    [catalog, owners]
  );

  const handleAddOwner = useCallback(async (name) => {
    const { owner, owners: updated } = await addOwner(name);
    setOwners(updated);
    return owner;
  }, []);

  const handleDeleteOwner = useCallback(async (owner) => {
    const { owners: updatedOwners, catalog: updatedCatalog } = await deleteOwner(owner);
    setOwners(updatedOwners);
    setCatalog(updatedCatalog);
  }, []);

  const handleAddItem = useCallback(async ({ owner, file }) => {
    const { catalog: updated } = await addCatalogItem({ owner, file });
    setCatalog(updated);
  }, []);

  const handleDeleteItem = useCallback(async (id) => {
    const updated = await deleteCatalogItem(id);
    setCatalog(updated);
  }, []);

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-zinc-950">
      <CameraScanner
        owners={owners}
        catalog={catalog}
        catalogStats={
          isLoaded
            ? catalogStats
            : { total: 0, ownersCount: 0, countsByOwner: {}, ownersWithItems: 0, isReady: false }
        }
        isCatalogOpen={isCatalogOpen}
        onOpenCatalog={() => setIsCatalogOpen(true)}
      />

      <CatalogModal
        isOpen={isCatalogOpen}
        owners={owners}
        catalog={catalog}
        catalogStats={catalogStats}
        onClose={() => setIsCatalogOpen(false)}
        onAddOwner={handleAddOwner}
        onDeleteOwner={handleDeleteOwner}
        onAddItem={handleAddItem}
        onDeleteItem={handleDeleteItem}
      />
    </div>
  );
}
