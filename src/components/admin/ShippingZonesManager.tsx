import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { ShippingZone } from '../../types';
import { useShop } from '../../context/ShopContext';
import { AdminDataTable, Column } from './common/AdminDataTable';
import { AdminModal } from './common/AdminModal';
import { AdminConfirmDialog } from './common/AdminConfirmDialog';
import { AdminBadge } from './common/AdminBadge';
import {
  Truck,
  Plus,
  Edit2,
  Trash2,
  MapPin,
  CheckCircle,
  AlertCircle,
  AlertTriangle,
  Loader2,
  Clock,
  Search,
  ChevronDown,
  ChevronUp,
  RefreshCw,
} from 'lucide-react';
import { getApiUrl } from '../../utils/api';
import {
  CANONICAL_BD_DISTRICTS,
  isCanonicalBdDistrict,
  normalizeShippingZoneCode,
  sortShippingZones,
  sanitizeDistrictList,
  validateShippingZonePayload,
  findOverlappingActiveDistricts,
} from '../../utils/shippingZoneValidation';

const escapeCsvCell = (value: unknown): string => {
  let str = (value === undefined || value === null ? '' : String(value)).replace(/\r\n/g, ' ').replace(/[\r\n]/g, ' ');
  if (/^[\s]*[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
};

const triggerCsvDownload = (fileName: string, headers: string[], rows: unknown[][]) => {
  const csvLines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', fileName.endsWith('.csv') ? fileName : `${fileName}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};

export const ShippingZonesManager: React.FC = () => {
  const { showToast, settings, shippingZones, can, refreshData } = useShop();
  const [zones, setZones] = useState<ShippingZone[]>(() => {
    try {
      const adminSaved = localStorage.getItem('uniqdrop_admin_shipping_zones');
      if (adminSaved) {
        const parsed = JSON.parse(adminSaved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return sortShippingZones(parsed);
        }
      }
    } catch { }

    if (Array.isArray(shippingZones) && shippingZones.length > 0) {
      return sortShippingZones(shippingZones);
    }

    return [];
  });

  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingZone, setEditingZone] = useState<ShippingZone | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Form State (string-backed numeric inputs for smooth typing/backspacing)
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [rateInput, setRateInput] = useState<string>('');
  const [freeThresholdInput, setFreeThresholdInput] = useState<string>('');
  const [estimatedDeliveryDays, setEstimatedDeliveryDays] = useState('1-3 Days');
  const [codAvailable, setCodAvailable] = useState(true);
  const [extraKgRateInput, setExtraKgRateInput] = useState<string>('0');
  const [displayOrderInput, setDisplayOrderInput] = useState<string>('1');
  const [districts, setDistricts] = useState<string[]>([]);
  const [isActive, setIsActive] = useState(true);
  const [districtSearch, setDistrictSearch] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);

  const persistZoneCaches = (sortedList: ShippingZone[]) => {
    try {
      localStorage.setItem('uniqdrop_admin_shipping_zones', JSON.stringify(sortedList));
      localStorage.setItem(
        'uniqdrop_shipping_zones',
        JSON.stringify(sortedList.filter((z) => z.isActive !== false))
      );
    } catch { }
  };

  const fetchZones = useCallback(async () => {
    try {
      setLoading(true);
      setFetchError('');
      const res = await fetch(getApiUrl('/api/admin/shipping-zones'));
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        const msg = errData?.error || errData?.message || `Failed to load shipping zones (HTTP ${res.status}).`;
        setFetchError(msg);
        showToast(msg, 'error');
        return;
      }
      const data = await res.json();
      if (Array.isArray(data)) {
        const sortedZones = sortShippingZones(data);
        setZones(sortedZones);
        persistZoneCaches(sortedZones);
      }
    } catch (e: any) {
      console.error('Fetch shipping zones error:', e);
      const msg = e?.message || 'Network error while loading shipping zones.';
      setFetchError(msg);
      showToast(msg, 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    fetchZones();
  }, [fetchZones]);

  const handleOpenModal = (zone?: ShippingZone) => {
    setError('');
    setDistrictSearch('');

    if (zone) {
      setEditingZone(zone);
      setName(zone.name);
      setCode(zone.code || '');
      setRateInput(String(zone.rate ?? 0));
      setFreeThresholdInput(zone.freeShippingThreshold ? String(zone.freeShippingThreshold) : '');
      setEstimatedDeliveryDays(zone.estimatedDeliveryDays || '1-3 Days');
      setCodAvailable(zone.codAvailable !== false);
      setExtraKgRateInput(String(zone.extraKgRate ?? 0));
      setDisplayOrderInput(String(zone.displayOrder ?? 1));
      setDistricts(sanitizeDistrictList(zone.districts || []));
      setIsActive(zone.isActive !== false);
      setShowAdvanced(
        Boolean(
          (zone.extraKgRate && zone.extraKgRate > 0) ||
          (zone.code && !['inside_dhaka', 'outside_dhaka', 'dhaka_suburbs'].includes(zone.code))
        )
      );
    } else {
      setEditingZone(null);
      setName('');
      setCode('');
      setRateInput('');
      setFreeThresholdInput('');
      setEstimatedDeliveryDays('1-3 Days');
      setCodAvailable(true);
      setExtraKgRateInput('0');
      setDisplayOrderInput(String((zones.length || 0) + 1));
      setDistricts([]);
      setIsActive(true);
      setShowAdvanced(false);
    }
    setModalOpen(true);
  };

  const selectAllDistricts = () => {
    setDistricts([...CANONICAL_BD_DISTRICTS]);
  };

  const clearDistricts = () => {
    setDistricts([]);
  };

  const toggleDistrict = (d: string) => {
    setDistricts((prev) =>
      prev.includes(d) ? prev.filter((item) => item !== d) : [...prev, d]
    );
  };

  // Non-canonical / legacy area entries (e.g. upazilas like Savar/Tongi) shown as removable chips
  const customAreaEntries = useMemo(
    () => districts.filter((d) => !isCanonicalBdDistrict(d)),
    [districts]
  );

  const canonicalSelectedCount = useMemo(
    () => districts.filter((d) => isCanonicalBdDistrict(d)).length,
    [districts]
  );

  // Map each district -> list of OTHER active zone names that already cover it (SHP-10)
  const otherActiveDistrictOwners = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const z of zones) {
      if (!z || z.isActive === false || z.id === editingZone?.id) continue;
      for (const d of z.districts || []) {
        const key = d.toLowerCase();
        const existing = map.get(key) || [];
        if (!existing.includes(z.name)) existing.push(z.name);
        map.set(key, existing);
      }
    }
    return map;
  }, [zones, editingZone?.id]);

  const overlappingDistricts = useMemo(() => {
    if (!isActive) return new Map<string, string[]>();
    return findOverlappingActiveDistricts(zones, districts, editingZone?.id);
  }, [zones, districts, editingZone?.id, isActive]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;

    if (rateInput.trim() === '') {
      setError('Shipping charge is required (enter 0 for free delivery).');
      return;
    }

    const rawPayload = {
      name: name.trim(),
      code: normalizeShippingZoneCode(code, name),
      rate: Number(rateInput),
      freeShippingThreshold: freeThresholdInput.trim() === '' ? 0 : Number(freeThresholdInput),
      estimatedDeliveryDays: estimatedDeliveryDays.trim() || '1-3 Days',
      codAvailable,
      extraKgRate: extraKgRateInput.trim() === '' ? 0 : Number(extraKgRateInput),
      districts,
      isActive,
      displayOrder: displayOrderInput.trim() === '' ? (zones.length + 1) : Number(displayOrderInput),
    };

    const validation = validateShippingZonePayload(rawPayload, {
      existingZones: zones,
      currentZone: editingZone || undefined,
      defaultDisplayOrder: zones.length + 1,
    });
    if (!validation.valid || !validation.data) {
      setError(validation.error || 'Please check the form values.');
      return;
    }

    try {
      setSaving(true);
      setError('');

      const url = editingZone
        ? getApiUrl(`/api/admin/shipping-zones/${encodeURIComponent(editingZone.id)}`)
        : getApiUrl('/api/admin/shipping-zones');
      const method = editingZone ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(validation.data),
      });

      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d.error || `Failed to save shipping zone (HTTP ${res.status})`);
      }

      const savedZone: ShippingZone = await res.json();

      setZones((prev) => {
        const updated = editingZone
          ? prev.map((z) => (z.id === editingZone.id ? { ...z, ...savedZone } : z))
          : [...prev.filter((z) => z.id !== savedZone.id), savedZone];
        const sorted = sortShippingZones(updated);
        persistZoneCaches(sorted);
        return sorted;
      });

      // Backend atomically persists canonical inside_dhaka / outside_dhaka rate changes to store_settings
      refreshData().catch(() => { });
      showToast(
        editingZone
          ? `Shipping zone "${savedZone.name}" updated successfully`
          : `Shipping zone "${savedZone.name}" created successfully`,
        'success'
      );
      setModalOpen(false);
    } catch (err: any) {
      setError(err.message || 'Error saving shipping zone');
      showToast(err.message || 'Failed to save shipping zone', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleZoneActive = async (zone: ShippingZone) => {
    if (!can('site_settings', 'edit') || togglingId === zone.id) return;
    const newActiveState = !zone.isActive;
    setTogglingId(zone.id);
    try {
      const res = await fetch(getApiUrl(`/api/admin/shipping-zones/${encodeURIComponent(zone.id)}`), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: newActiveState }),
      });

      if (res.ok) {
        const savedZone: ShippingZone = await res.json().catch(() => ({ ...zone, isActive: newActiveState }));
        setZones((prev) => {
          const updated = sortShippingZones(
            prev.map((z) => (z.id === zone.id ? { ...z, ...savedZone } : z))
          );
          persistZoneCaches(updated);
          return updated;
        });
        refreshData().catch(() => { });
        showToast(
          `Shipping zone "${zone.name}" is now ${newActiveState ? 'Active' : 'Disabled'}`,
          'info'
        );
      } else {
        const d = await res.json().catch(() => ({}));
        showToast(d.error || 'Failed to update zone status', 'error');
      }
    } catch {
      showToast('Failed to update zone status', 'error');
    } finally {
      setTogglingId(null);
    }
  };

  const handleDelete = async () => {
    if (!confirmDeleteId || deleting) return;
    setDeleting(true);
    try {
      const res = await fetch(getApiUrl(`/api/admin/shipping-zones/${encodeURIComponent(confirmDeleteId)}`), {
        method: 'DELETE',
      });
      if (res.ok) {
        setZones((prev) => {
          const updated = prev.filter((z) => z.id !== confirmDeleteId);
          persistZoneCaches(updated);
          return updated;
        });
        refreshData().catch(() => { });
        showToast('Shipping zone deleted successfully', 'success');
        setConfirmDeleteId(null);
      } else {
        const d = await res.json().catch(() => ({}));
        showToast(d.error || 'Failed to delete shipping zone', 'error');
      }
    } catch (e) {
      console.error('Delete zone error:', e);
      showToast('Failed to delete shipping zone', 'error');
    } finally {
      setDeleting(false);
    }
  };

  // Filter canonical 64 districts based on search
  const filteredDistricts = useMemo(() => {
    if (!districtSearch.trim()) return CANONICAL_BD_DISTRICTS;
    const q = districtSearch.toLowerCase().trim();
    return CANONICAL_BD_DISTRICTS.filter((d) => d.toLowerCase().includes(q));
  }, [districtSearch]);

  // Active-only exact-code KPI metrics with consistent 80/120 fallback (SHP-13)
  const activeZones = useMemo(() => zones.filter((z) => z.isActive !== false), [zones]);

  const insideDhakaRate = useMemo(() => {
    const inside = activeZones.find(
      (z) => z.code === 'inside_dhaka' || z.name.trim().toLowerCase() === 'inside dhaka'
    );
    return inside ? inside.rate : (settings?.shippingFeeInsideDhaka ?? 80);
  }, [activeZones, settings?.shippingFeeInsideDhaka]);

  const outsideDhakaRate = useMemo(() => {
    const outside = activeZones.find(
      (z) => z.code === 'outside_dhaka' || z.name.trim().toLowerCase() === 'outside dhaka'
    );
    return outside ? outside.rate : (settings?.shippingFeeOutsideDhaka ?? 120);
  }, [activeZones, settings?.shippingFeeOutsideDhaka]);

  // Check if any of the 64 BD districts are uncovered when no active catch-all zone exists
  const uncoveredDistricts = useMemo(() => {
    if (activeZones.length === 0) return [];
    const hasCatchAll = activeZones.some((z) => !Array.isArray(z.districts) || z.districts.length === 0);
    if (hasCatchAll) return [];
    const covered = new Set<string>();
    for (const z of activeZones) {
      for (const d of z.districts || []) {
        covered.add(d.toLowerCase());
      }
    }
    return CANONICAL_BD_DISTRICTS.filter((d) => !covered.has(d.toLowerCase()));
  }, [activeZones]);

  const confirmDeleteZone = useMemo(
    () => (confirmDeleteId ? zones.find((z) => z.id === confirmDeleteId) || null : null),
    [confirmDeleteId, zones]
  );

  // Full custom CSV export with all shipping zone fields (SHP-12)
  const handleExportCsv = useCallback(() => {
    if (!can('site_settings', 'export')) return;
    const headers = [
      'Zone ID',
      'Zone Name',
      'Code',
      'Delivery Rate (BDT)',
      'Free Delivery Above (BDT)',
      'Extra Kg Rate (BDT)',
      'Estimated Delivery Time',
      'COD Available',
      'Status',
      'Sort Order',
      'Districts Count',
      'Districts',
    ];
    const rows = zones.map((z) => [
      z.id,
      z.name,
      z.code,
      z.rate,
      z.freeShippingThreshold || 0,
      z.extraKgRate || 0,
      z.estimatedDeliveryDays || '1-3 Days',
      z.codAvailable !== false ? 'Yes' : 'No',
      z.isActive !== false ? 'Active' : 'Disabled',
      z.displayOrder ?? 0,
      Array.isArray(z.districts) ? z.districts.length : 0,
      Array.isArray(z.districts) && z.districts.length > 0 ? z.districts.join(', ') : 'Catch-All (Unmatched)',
    ]);
    triggerCsvDownload('uniqdrop-shipping-zones.csv', headers, rows);
  }, [can, zones]);

  const columns: Column<ShippingZone>[] = [
    {
      key: 'name',
      header: 'Zone & Coverage',
      sortable: true,
      render: (z) => (
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 border border-blue-200/60 font-bold">
            <Truck className="w-5 h-5" />
          </div>
          <div>
            <div className="font-semibold text-slate-900 text-xs sm:text-sm flex items-center gap-1.5 flex-wrap">
              <span>{z.name}</span>
              <span className="text-[10px] font-mono text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded">
                {z.code}
              </span>
            </div>
            <div className="text-[11px] sm:text-xs text-slate-500 flex items-center gap-1.5 mt-0.5 font-medium">
              <MapPin className="w-3.5 h-3.5 text-slate-400" />
              <span>
                {z.districts?.length ? `${z.districts.length} District(s)` : 'Catch-All (Unmatched)'}
              </span>
            </div>
          </div>
        </div>
      ),
    },
    {
      key: 'rate',
      header: 'Delivery Rate',
      sortable: true,
      render: (z) => (
        <div>
          <div className="font-bold text-slate-900 text-xs sm:text-sm">৳{z.rate}</div>
          {z.freeShippingThreshold > 0 && (
            <div className="text-[10px] sm:text-[11px] text-emerald-600 font-semibold">
              Free above ৳{z.freeShippingThreshold}
            </div>
          )}
          {z.extraKgRate > 0 && (
            <div className="text-[10px] text-slate-400 font-medium">
              +৳{z.extraKgRate}/extra kg
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'estimatedDeliveryDays',
      header: 'Delivery Time',
      sortable: true,
      render: (z) => (
        <div className="flex items-center gap-1.5 text-xs sm:text-sm text-slate-700 font-semibold">
          <Clock className="w-3.5 h-3.5 text-slate-400" />
          <span>{z.estimatedDeliveryDays}</span>
        </div>
      ),
    },
    {
      key: 'codAvailable',
      header: 'COD Status',
      render: (z) => (
        <AdminBadge variant={z.codAvailable ? 'success' : 'warning'}>
          {z.codAvailable ? 'COD Enabled' : 'Prepaid Only'}
        </AdminBadge>
      ),
    },
    {
      key: 'isActive',
      header: 'Status',
      sortable: true,
      render: (z) => {
        const isRowToggling = togglingId === z.id;
        const canEdit = can('site_settings', 'edit');
        return (
          <button
            type="button"
            disabled={!canEdit || isRowToggling}
            onClick={() => handleToggleZoneActive(z)}
            className={`px-2.5 py-1 rounded-full text-xs font-medium transition-colors border flex items-center gap-1.5 ${canEdit && !isRowToggling ? 'cursor-pointer' : 'cursor-not-allowed opacity-75'
              } ${z.isActive
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
              }`}
            title={canEdit ? 'Click to toggle status' : 'View only'}
          >
            {isRowToggling ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <span className={`w-1.5 h-1.5 rounded-full ${z.isActive ? 'bg-emerald-600' : 'bg-slate-400'}`} />
            )}
            <span>{z.isActive ? 'Active' : 'Disabled'}</span>
          </button>
        );
      },
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (z) => (
        <div className="flex items-center justify-end gap-1.5">
          {can('site_settings', 'edit') && (
            <button
              type="button"
              onClick={() => handleOpenModal(z)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer"
              title="Edit Shipping Zone"
            >
              <Edit2 className="w-4 h-4" />
            </button>
          )}
          {can('site_settings', 'delete') && (
            <button
              type="button"
              onClick={() => setConfirmDeleteId(z.id)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
              title="Delete Shipping Zone"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6 w-full">
      {/* Top Banner & Header */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-none flex items-center justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold shadow-none shrink-0">
              <Truck className="w-4.5 h-4.5 sm:w-5 sm:h-5 shrink-0" />
            </div>
            <div>
              <h1 className="text-base sm:text-2xl font-bold text-slate-900 tracking-tight leading-snug">
                <span className="block sm:inline">Shipping</span>{' '}
                <span className="block sm:inline">Zones</span>
              </h1>
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={fetchZones}
            disabled={loading}
            title="Refresh Shipping Zones"
            className="inline-flex items-center justify-center p-2.5 rounded-xl border border-slate-200 hover:border-slate-300 hover:bg-slate-50 text-slate-600 transition-all cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          {can('site_settings', 'create') && (
            <button
              type="button"
              onClick={() => handleOpenModal()}
              className="inline-flex items-center justify-center gap-2 min-w-[136px] px-[15px] py-[9px] bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white rounded-xl font-semibold text-[13px] sm:text-sm transition-all duration-200 cursor-pointer group whitespace-nowrap shrink-0"
            >
              <span className="w-5 h-5 rounded-full bg-white/20 group-hover:bg-white/30 flex items-center justify-center transition-all duration-200 group-hover:scale-105 shrink-0">
                <Plus className="w-3.5 h-3.5 text-white stroke-[2.5]" />
              </span>
              <span className="inline-flex items-center leading-none">Add Shipping Zone</span>
            </button>
          )}
        </div>
      </div>

      {/* Error Banner */}
      {fetchError && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl flex items-center justify-between gap-3 text-xs sm:text-sm text-rose-700 font-medium">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
            <span>{fetchError}</span>
          </div>
          <button
            type="button"
            onClick={fetchZones}
            className="px-3 py-1 rounded-lg bg-white border border-rose-200 hover:bg-rose-100 text-rose-700 font-semibold text-xs cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Uncovered Districts Alert */}
      {!loading && uncoveredDistricts.length > 0 && (
        <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-2.5 text-xs sm:text-sm text-amber-800 font-medium">
          <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 mt-0.5" />
          <div>
            <span className="font-bold">{uncoveredDistricts.length} district(s)</span> are not assigned to any active zone (and no active catch-all zone exists):{' '}
            <span className="font-semibold">
              {uncoveredDistricts.slice(0, 6).join(', ')}
              {uncoveredDistricts.length > 6 ? ` +${uncoveredDistricts.length - 6} more` : ''}
            </span>
            . Assign them to a zone or keep a catch-all zone active so checkout rates stay predictable.
          </div>
        </div>
      )}

      {/* KPI Stats Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200/80 shadow-xs flex items-center gap-2.5 sm:gap-3">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold shrink-0">
            <Truck className="w-4.5 h-4.5 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-base sm:text-xl font-bold text-slate-900 truncate">{zones.length}</div>
            <div className="text-xs sm:text-sm font-semibold text-slate-500 truncate">Configured Zones</div>
          </div>
        </div>

        <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200/80 shadow-xs flex items-center gap-2.5 sm:gap-3">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold shrink-0">
            <CheckCircle className="w-4.5 h-4.5 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-base sm:text-xl font-bold text-slate-900 truncate">
              {activeZones.length}
            </div>
            <div className="text-xs sm:text-sm font-semibold text-slate-500 truncate">Active Zones</div>
          </div>
        </div>

        <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200/80 shadow-xs flex items-center gap-2.5 sm:gap-3">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold shrink-0">
            <MapPin className="w-4.5 h-4.5 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-base sm:text-xl font-bold text-slate-900 truncate">৳{insideDhakaRate}</div>
            <div className="text-xs sm:text-sm font-semibold text-slate-500 truncate">Inside Dhaka Rate</div>
          </div>
        </div>

        <div className="bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200/80 shadow-xs flex items-center gap-2.5 sm:gap-3">
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center font-bold shrink-0">
            <MapPin className="w-4.5 h-4.5 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-base sm:text-xl font-bold text-slate-900 truncate">৳{outsideDhakaRate}</div>
            <div className="text-xs sm:text-sm font-semibold text-slate-500 truncate">Outside Dhaka Rate</div>
          </div>
        </div>
      </div>

      {/* Data Table */}
      <AdminDataTable
        data={zones}
        columns={columns}
        keyExtractor={(z) => z.id}
        searchPlaceholder="Search zones by name, code, or district..."
        searchableFields={['name', 'code', 'estimatedDeliveryDays', 'districts']}
        exportFileName="uniqdrop-shipping-zones"
        onExportCsv={handleExportCsv}
        canExport={can('site_settings', 'export')}
        isLoading={loading && zones.length === 0}
        emptyMessage={fetchError ? 'Unable to load shipping zones.' : 'No shipping zones configured yet.'}
      />

      {/* Add / Edit Modal */}
      <AdminModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingZone ? `Edit Shipping Zone: ${editingZone.name}` : 'Add Shipping Zone'}
        maxWidth="2xl"
        maxHeight="max-h-[78vh] sm:max-h-[74vh]"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 flex items-center gap-2 text-xs font-medium">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          {/* Row 1: Zone Name & Shipping Charge */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
            <div>
              <label className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1.5">
                Zone Name <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                maxLength={120}
                placeholder="e.g. Inside Dhaka"
                value={name}
                onChange={(e) => {
                  const val = e.target.value;
                  setName(val);
                  setError('');
                  if (!editingZone) {
                    setCode(normalizeShippingZoneCode('', val));
                  }
                }}
                className="w-full px-3.5 py-2 sm:py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
              />
            </div>
            <div>
              <label className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1.5">
                Shipping Charge (৳) <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                required
                min={0}
                max={1000000}
                step="any"
                placeholder="0 = Free"
                value={rateInput}
                onChange={(e) => {
                  setRateInput(e.target.value);
                  setError('');
                }}
                className="w-full px-3.5 py-2 sm:py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
              />
            </div>
          </div>

          {/* Row 2: Free Delivery Above & Estimated Delivery Time */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 sm:gap-4">
            <div>
              <label className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1.5">
                Free Delivery Above (৳) <span className="font-normal text-slate-400">(Optional)</span>
              </label>
              <input
                type="number"
                min={0}
                max={10000000}
                step="any"
                placeholder="0 = Disabled"
                value={freeThresholdInput}
                onChange={(e) => setFreeThresholdInput(e.target.value)}
                className="w-full px-3.5 py-2 sm:py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
              />
            </div>
            <div>
              <label className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1.5">
                Estimated Delivery Time
              </label>
              <input
                type="text"
                maxLength={60}
                placeholder="e.g. 1-2 Days"
                value={estimatedDeliveryDays}
                onChange={(e) => setEstimatedDeliveryDays(e.target.value)}
                className="w-full px-3.5 py-2 sm:py-2.5 bg-white border border-slate-200 rounded-xl text-xs sm:text-sm font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all"
              />
            </div>
          </div>

          {/* Row 3: Clean Inline Checkboxes */}
          <div className="flex flex-wrap items-center gap-6 py-1">
            <label className="flex items-center gap-2 cursor-pointer select-none text-xs sm:text-sm font-medium text-slate-700 hover:text-slate-900">
              <input
                type="checkbox"
                checked={codAvailable}
                onChange={(e) => setCodAvailable(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
              />
              <span>Cash on Delivery (COD)</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer select-none text-xs sm:text-sm font-medium text-slate-700 hover:text-slate-900">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
              />
              <span>Active</span>
            </label>
          </div>

          {/* Row 4: Districts (Clean 3-column checkbox list with search, overlap awareness, and Select All / Clear) */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs sm:text-sm font-semibold text-slate-700">
                Districts <span className="font-normal text-slate-400 text-[11px] sm:text-xs">(leave empty = catch-all / default)</span>
              </label>
              <div className="flex items-center gap-2 text-xs sm:text-sm">
                <button
                  type="button"
                  onClick={selectAllDistricts}
                  className="font-medium text-blue-600 hover:text-blue-700 cursor-pointer transition-colors"
                >
                  Select All
                </button>
                <span className="text-slate-300">|</span>
                <button
                  type="button"
                  onClick={clearDistricts}
                  className="font-medium text-slate-500 hover:text-slate-700 cursor-pointer transition-colors"
                >
                  Clear
                </button>
              </div>
            </div>

            {/* Legacy / Custom sub-area chips (removable individually so no ghost entries get stuck) */}
            {customAreaEntries.length > 0 && (
              <div className="mb-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-semibold text-slate-500 mr-1">Custom areas:</span>
                {customAreaEntries.map((area) => (
                  <button
                    key={area}
                    type="button"
                    onClick={() => toggleDistrict(area)}
                    title="Click to remove custom area"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white border border-slate-200 hover:border-rose-300 hover:text-rose-600 text-[11px] font-medium text-slate-700 cursor-pointer transition-colors"
                  >
                    <span>{area}</span>
                    <span aria-hidden="true">×</span>
                  </button>
                ))}
              </div>
            )}

            {/* Clean District Search */}
            <div className="relative mb-2">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                placeholder="Search districts..."
                value={districtSearch}
                onChange={(e) => setDistrictSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 bg-white placeholder:text-slate-400 text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all font-medium"
              />
            </div>

            {/* Clean Scrollable 3-Column Checkbox Box */}
            <div className="border border-slate-200 rounded-xl p-3.5 bg-white max-h-44 overflow-y-auto">
              {filteredDistricts.length === 0 ? (
                <p className="text-xs sm:text-sm text-slate-400 text-center py-4">No matching districts found</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-y-2.5 gap-x-4">
                  {filteredDistricts.map((d) => {
                    const isSelected = districts.includes(d);
                    const owners = otherActiveDistrictOwners.get(d.toLowerCase());
                    return (
                      <label
                        key={d}
                        className="flex items-center gap-2 cursor-pointer select-none text-xs sm:text-sm text-slate-700 hover:text-slate-900 group"
                        title={owners ? `Also assigned in active zone: ${owners.join(', ')}` : undefined}
                      >
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleDistrict(d)}
                          className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer shrink-0"
                        />
                        <span className={`truncate ${isSelected ? 'font-semibold text-slate-900' : 'text-slate-600 group-hover:text-slate-900 font-medium'}`}>
                          {d}
                        </span>
                        {owners && (
                          <span className="text-[10px] font-semibold text-amber-600 bg-amber-50 px-1 rounded shrink-0">
                            •
                          </span>
                        )}
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Overlapping Districts Warning (SHP-10) */}
            {overlappingDistricts.size > 0 && (
              <div className="mt-2 p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] sm:text-xs text-amber-800 flex items-start gap-2">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-600 mt-0.5" />
                <span>
                  <b>{overlappingDistricts.size} selected district(s)</b> also exist in another active zone (
                  {Array.from(overlappingDistricts.entries())
                    .slice(0, 3)
                    .map(([dist, owners]) => `${dist} → ${owners.join('/')}`)
                    .join(', ')}
                  {overlappingDistricts.size > 3 ? `, +${overlappingDistricts.size - 3} more` : ''}). The zone with the lowest Sort Order takes priority at checkout.
                </span>
              </div>
            )}

            {/* Subtle Helper Footnote */}
            <p className="text-[11px] sm:text-xs text-slate-500 mt-1.5 font-medium">
              {districts.length === 0
                ? 'No districts selected — this zone will apply to all unmatched districts (catch-all).'
                : `${canonicalSelectedCount} of ${CANONICAL_BD_DISTRICTS.length} districts selected${customAreaEntries.length > 0 ? ` (+ ${customAreaEntries.length} custom area)` : ''}.`}
            </p>
          </div>

          {/* Row 5: Collapsible Advanced Settings */}
          <div>
            <button
              type="button"
              onClick={() => setShowAdvanced(!showAdvanced)}
              className="text-xs sm:text-sm font-medium text-slate-500 hover:text-slate-800 flex items-center gap-1 cursor-pointer transition-colors"
            >
              <span>{showAdvanced ? 'Hide advanced settings' : '+ More settings (Extra kg fee, Zone code, Sort order)'}</span>
              {showAdvanced ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>

            {showAdvanced && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 mt-2 bg-slate-50 rounded-xl border border-slate-200 animate-in fade-in">
                <div>
                  <label className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1">Extra Charge / kg (৳)</label>
                  <input
                    type="number"
                    min={0}
                    max={100000}
                    step="any"
                    value={extraKgRateInput}
                    onChange={(e) => setExtraKgRateInput(e.target.value)}
                    className="w-full px-3 py-2 bg-white rounded-xl border border-slate-200 text-xs sm:text-sm text-slate-900 font-medium focus:outline-none focus:border-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1">Zone Identifier Code</label>
                  <input
                    type="text"
                    maxLength={64}
                    placeholder="e.g. inside_dhaka"
                    value={code}
                    onChange={(e) => {
                      setCode(e.target.value);
                      setError('');
                    }}
                    className="w-full px-3 py-2 bg-white rounded-xl border border-slate-200 text-xs sm:text-sm text-slate-900 focus:outline-none focus:border-blue-500 font-medium"
                  />
                </div>
                <div>
                  <label className="block text-xs sm:text-sm font-semibold text-slate-700 mb-1">Sort Order</label>
                  <input
                    type="number"
                    min={1}
                    max={10000}
                    step={1}
                    value={displayOrderInput}
                    onChange={(e) => setDisplayOrderInput(e.target.value)}
                    className="w-full px-3 py-2 bg-white rounded-xl border border-slate-200 text-xs sm:text-sm text-slate-900 font-medium focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-end gap-2.5 sm:gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 sm:px-5 py-2 sm:py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium rounded-xl transition-colors cursor-pointer text-xs sm:text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 sm:px-6 py-2 sm:py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white font-medium rounded-xl transition-colors cursor-pointer flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 animate-spin" />}
              <span>{editingZone ? 'Save Changes' : 'Add Zone'}</span>
            </button>
          </div>
        </form>
      </AdminModal>

      {/* Delete Confirmation Dialog */}
      <AdminConfirmDialog
        isOpen={Boolean(confirmDeleteId)}
        onClose={() => !deleting && setConfirmDeleteId(null)}
        onConfirm={handleDelete}
        title={confirmDeleteZone ? `Delete "${confirmDeleteZone.name}"?` : 'Delete Shipping Zone?'}
        message={
          confirmDeleteZone
            ? `Are you sure you want to permanently delete "${confirmDeleteZone.name}" (${confirmDeleteZone.code})? Customer checkout will automatically resolve orders using the remaining active zones.`
            : 'Are you sure you want to delete this shipping zone? Customer checkout will automatically fall back to default delivery rates.'
        }
        confirmText="Delete Zone"
        variant="danger"
        isLoading={deleting}
      />
    </div>
  );
};
