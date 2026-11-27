import { useCallback, useEffect, useMemo, useState } from 'react';
import CameraScanner from './components/CameraScanner';
import CatalogModal from './components/CatalogModal';
import {
  addCatalogItem,
  deleteCatalogItem,
  getCatalogStats,
  seedSampleCatalogIfEmpty,
} from './services/storageService';

export default function App() {
  const [catalog, setCatalog] = useState([]);
  const [isCatalogLoaded, setIsCatalogLoaded] = useState(false);
  const [isCatalogOpen, setIsCatalogOpen] = useState(false);

  useEffect(() => {
    let active = true;
    seedSampleCatalogIfEmpty().then((items) => {
      if (active) {
        setCatalog(items);
        setIsCatalogLoaded(true);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const catalogStats = useMemo(() => getCatalogStats(catalog), [catalog]);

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
        catalog={catalog}
        catalogStats={
          isCatalogLoaded
            ? catalogStats
            : { total: 0, alecCount: 0, andhyCount: 0, isReady: false }
        }
        isCatalogOpen={isCatalogOpen}
        onOpenCatalog={() => setIsCatalogOpen(true)}
      />

      <CatalogModal
        isOpen={isCatalogOpen}
        catalog={catalog}
        catalogStats={catalogStats}
        onClose={() => setIsCatalogOpen(false)}
        onAddItem={handleAddItem}
        onDeleteItem={handleDeleteItem}
      />
    </div>
  );
}
