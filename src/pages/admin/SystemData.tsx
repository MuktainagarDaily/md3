import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Download, Upload } from 'lucide-react';
import { MasterExportModal } from '@/components/admin/MasterExportModal';
import { MasterImportModal } from '@/components/admin/MasterImportModal';
import { BranchTabs } from '@/components/admin/layout/BranchTabs';
import { ADMIN_NAV } from '@/components/admin/layout/adminNav';

export default function SystemData() {
  const qc = useQueryClient();
  const [showExport, setShowExport] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const hub = ADMIN_NAV.find((h) => h.key === 'system')!;

  return (
    <div>
      <BranchTabs leaves={hub.leaves} />
      <div className="rounded-xl border bg-card p-5">
        <h2 className="font-semibold mb-1">Master Export / Import</h2>
        <p className="text-sm text-muted-foreground mb-4">Backup or restore shops, categories, requests, claims, and images as a single CSV bundle.</p>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setShowExport(true)}
            className="px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 transition flex items-center gap-2"
          >
            <Download className="w-4 h-4" /> Export everything
          </button>
          <button
            onClick={() => setShowImport(true)}
            className="px-4 py-2 rounded-lg border bg-background text-foreground text-sm font-semibold hover:bg-muted transition flex items-center gap-2"
          >
            <Upload className="w-4 h-4" /> Import bundle
          </button>
        </div>
      </div>

      <MasterExportModal open={showExport} onClose={() => setShowExport(false)} />
      {showImport && (
        <MasterImportModal
          onClose={() => setShowImport(false)}
          onDone={() => {
            qc.invalidateQueries({ queryKey: ['admin-shops'] });
            qc.invalidateQueries({ queryKey: ['admin-categories'] });
            qc.invalidateQueries({ queryKey: ['admin-stats'] });
          }}
        />
      )}
    </div>
  );
}
