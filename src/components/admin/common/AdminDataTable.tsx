import React, { useState, useMemo, useEffect } from 'react';
import { sanitizeCsvCell } from '../../../utils/csvExport';
import { Search, ChevronDown, ChevronLeft, ChevronRight, Download, ArrowUpDown, X } from 'lucide-react';

export interface Column<T> {
  key: string;
  header: string;
  render?: (item: T) => React.ReactNode;
  sortable?: boolean;
  className?: string;
}

interface AdminDataTableProps<T> {
  columns: Column<T>[];
  data: T[];
  keyExtractor: (item: T) => string;
  searchPlaceholder?: string;
  searchableFields?: (keyof T | string)[];
  filters?: React.ReactNode;
  actions?: React.ReactNode;
  bulkActions?: (selectedIds: string[]) => React.ReactNode;
  selectable?: boolean;
  isLoading?: boolean;
  emptyMessage?: string;
  exportFileName?: string;
  onExportCsv?: () => void;
  canExport?: boolean;
  pageSizeDefault?: number;
  headerRowClassName?: string;
  tableClassName?: string;
}

export function AdminDataTable<T extends Record<string, any>>({
  columns,
  data,
  keyExtractor,
  searchPlaceholder = 'Search records...',
  searchableFields = [],
  filters,
  actions,
  bulkActions,
  selectable = Boolean(bulkActions),
  isLoading = false,
  emptyMessage = 'No records found.',
  exportFileName = 'data_export.csv',
  onExportCsv,
  canExport = true,
  pageSizeDefault = 10,
  headerRowClassName,
  tableClassName,
}: AdminDataTableProps<T>) {
  const [searchTerm, setSearchTerm] = useState('');
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(pageSizeDefault);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // 1. Filter data based on search term
  const filteredData = useMemo(() => {
    if (!searchTerm.trim()) return data;
    const term = searchTerm.toLowerCase().trim();

    return data.filter((item) => {
      if (searchableFields.length > 0) {
        return searchableFields.some((field) => {
          const val = item[field as string];
          if (val === undefined || val === null) return false;
          const searchStr = typeof val === 'object' ? JSON.stringify(val) : String(val);
          return searchStr.toLowerCase().includes(term);
        });
      }
      return Object.values(item).some((val) => {
        if (typeof val === 'string' || typeof val === 'number') {
          return String(val).toLowerCase().includes(term);
        }
        return false;
      });
    });
  }, [data, searchTerm, searchableFields]);

  // 2. Sort data
  const sortedData = useMemo(() => {
    if (!sortKey) return filteredData;
    return [...filteredData].sort((a, b) => {
      const valA = a[sortKey];
      const valB = b[sortKey];
      if (valA === valB) return 0;
      if (valA === undefined || valA === null) return 1;
      if (valB === undefined || valB === null) return -1;
      if (typeof valA === 'number' && typeof valB === 'number') {
        return sortDirection === 'asc' ? valA - valB : valB - valA;
      }
      const strA = String(valA).toLowerCase();
      const strB = String(valB).toLowerCase();
      return sortDirection === 'asc' ? strA.localeCompare(strB) : strB.localeCompare(strA);
    });
  }, [filteredData, sortKey, sortDirection]);

  // 3. Pagination (clamp currentPage when external filters or search reduce totalPages — SL-07)
  const totalPages = Math.max(1, Math.ceil(sortedData.length / pageSize));
  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(1);
    }
  }, [currentPage, totalPages]);

  const safeCurrentPage = Math.min(currentPage, totalPages);
  const paginatedData = useMemo(() => {
    const start = (safeCurrentPage - 1) * pageSize;
    return sortedData.slice(start, start + pageSize);
  }, [sortedData, safeCurrentPage, pageSize]);

  // Handle header sorting click
  const handleSort = (key: string) => {
    if (sortKey === key) {
      if (sortDirection === 'asc') {
        setSortDirection('desc');
      } else {
        setSortKey(null);
      }
    } else {
      setSortKey(key);
      setSortDirection('asc');
    }
  };

  // Selection handlers
  const isAllSelected = paginatedData.length > 0 && paginatedData.every((item) => selectedIds.includes(keyExtractor(item)));
  const handleToggleSelectAll = () => {
    if (isAllSelected) {
      const pageKeys = new Set(paginatedData.map(keyExtractor));
      setSelectedIds((prev) => prev.filter((id) => !pageKeys.has(id)));
    } else {
      const newIds = new Set([...selectedIds, ...paginatedData.map(keyExtractor)]);
      setSelectedIds(Array.from(newIds));
    }
  };

  const handleToggleSelectRow = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]));
  };

  // Default CSV Export
  const handleDefaultCsvExport = () => {
    if (!canExport) return;
    if (onExportCsv) {
      onExportCsv();
      return;
    }
    const exportCols = columns.filter((col) => col.key !== 'actions');
    const headers = exportCols.map((col) => sanitizeCsvCell(col.header)).join(',');
    const rows = sortedData.map((item) =>
      exportCols.map((col) => sanitizeCsvCell(item[col.key])).join(',')
    );
    const blob = new Blob([[headers, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', exportFileName.endsWith('.csv') ? exportFileName : `${exportFileName}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden flex flex-col space-y-4 p-3.5 sm:p-5">
      {/* Top Controls: Search, Filters, Actions */}
      {filters ? (
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
          {/* Search */}
          <div className="relative flex-1 min-w-[200px] max-w-md lg:max-w-xs xl:max-w-sm">
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              placeholder={searchPlaceholder}
              className="w-full h-10 bg-white border border-slate-200 hover:border-slate-300 focus:border-blue-500 rounded-xl pl-9 pr-8 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-4 focus:ring-blue-500/10 transition-all"
            />
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            {searchTerm && (
              <button
                type="button"
                onClick={() => {
                  setSearchTerm('');
                  setCurrentPage(1);
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Filters, Actions and Export Button in same row on desktop and mobile */}
          <div className="flex items-center gap-1.5 sm:gap-2 flex-nowrap lg:justify-end shrink-0 max-w-full overflow-x-auto no-scrollbar">
            {filters}
            {actions}
            {canExport && (
              <button
                type="button"
                onClick={handleDefaultCsvExport}
                title="Export to CSV"
                className="inline-flex items-center justify-center gap-1 sm:gap-1.5 h-10 px-2.5 sm:px-3.5 text-xs font-medium text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-50 border border-slate-200 hover:border-slate-300 rounded-xl transition-all cursor-pointer active:scale-95 shrink-0"
              >
                <Download className="w-3.5 h-3.5 text-slate-500" />
                <span>Export</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-2.5 sm:gap-3">
          {/* Search */}
          <div className="relative flex-1 min-w-0 max-w-md">
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              placeholder={searchPlaceholder}
              className="w-full h-10 bg-white border border-slate-200 hover:border-slate-300 focus:border-blue-500 rounded-xl pl-9 pr-8 text-xs font-medium text-slate-800 placeholder:text-slate-400 placeholder:truncate focus:outline-none focus:ring-4 focus:ring-blue-500/10 transition-all"
            />
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            {searchTerm && (
              <button
                type="button"
                onClick={() => {
                  setSearchTerm('');
                  setCurrentPage(1);
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Actions & Export */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {actions}
            {canExport && (
              <button
                type="button"
                onClick={handleDefaultCsvExport}
                title="Export to CSV"
                className="inline-flex items-center justify-center gap-1.5 h-10 px-3 sm:px-3.5 text-xs font-medium text-slate-700 hover:text-slate-900 bg-white hover:bg-slate-50 border border-slate-200 hover:border-slate-300 rounded-xl transition-all cursor-pointer active:scale-95 shrink-0"
              >
                <Download className="w-3.5 h-3.5 text-slate-500" />
                <span className="inline">Export</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Bulk actions banner if any selected */}
      {selectedIds.length > 0 && bulkActions && (
        <div className="bg-blue-50 border border-blue-200/80 rounded-xl px-4 py-2.5 flex items-center justify-between text-xs animate-in fade-in duration-150">
          <span className="font-bold text-blue-900">
            {selectedIds.length} item{selectedIds.length > 1 ? 's' : ''} selected
          </span>
          <div className="flex items-center gap-2">{bulkActions(selectedIds)}</div>
        </div>
      )}

      {/* Table Container */}
      <div className="overflow-x-auto rounded-xl border border-slate-200/60">
        <table className={`w-full text-left text-xs border-collapse ${tableClassName || 'min-w-[800px]'}`}>
          <thead>
            <tr className={`bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-xs text-[12px] ${headerRowClassName || ''}`}>
              {selectable && (
                <th className="p-3 w-10 text-center">
                  <input
                    type="checkbox"
                    checked={isAllSelected}
                    onChange={handleToggleSelectAll}
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                  />
                </th>
              )}
              {columns.map((col) => (
                <th
                  key={col.key}
                  onClick={() => col.sortable && handleSort(col.key)}
                  className={`p-3 select-none text-[12px] ${col.sortable ? 'cursor-pointer hover:text-slate-800' : ''} ${
                    col.className || ''
                  }`}
                >
                  <div className="inline-flex items-center gap-1">
                    <span>{col.header}</span>
                    {col.sortable && (
                      <ArrowUpDown
                        className={`w-3 h-3 ${sortKey === col.key ? 'text-blue-600' : 'text-slate-400'}`}
                      />
                    )}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {isLoading ? (
              <tr>
                <td colSpan={columns.length + (selectable ? 1 : 0)} className="p-8 text-center text-slate-400">
                  <div className="inline-flex items-center gap-2">
                    <span className="w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
                    <span>Loading data...</span>
                  </div>
                </td>
              </tr>
            ) : paginatedData.length === 0 ? (
              <tr>
                <td colSpan={columns.length + (selectable ? 1 : 0)} className="p-8 text-center text-slate-500 font-medium">
                  {emptyMessage}
                </td>
              </tr>
            ) : (
              paginatedData.map((item) => {
                const id = keyExtractor(item);
                const isSelected = selectedIds.includes(id);
                return (
                  <tr
                    key={id}
                    className={`transition-colors hover:bg-slate-50/70 ${isSelected ? 'bg-blue-50/40' : ''}`}
                  >
                    {selectable && (
                      <td className="p-3 text-center">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleToggleSelectRow(id)}
                          className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                        />
                      </td>
                    )}
                    {columns.map((col) => (
                      <td key={col.key} className={`p-3 text-slate-700 ${col.className || ''}`}>
                        {col.render ? col.render(item) : item[col.key]}
                      </td>
                    ))}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination & Summary Footer */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2 text-xs text-slate-500">
        <div className="flex items-center gap-2">
          <span>Showing</span>
          <div className="relative inline-flex items-center">
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setCurrentPage(1);
              }}
              className="appearance-none bg-white border border-slate-200 hover:border-slate-300 rounded-lg pl-2 pr-5 py-1 text-xs font-semibold text-slate-700 cursor-pointer shadow-2xs focus:outline-none focus:ring-2 focus:ring-blue-100"
            >
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
            <ChevronDown className="w-3 h-3 text-slate-400 absolute right-1.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
          <span>of {sortedData.length} records</span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={safeCurrentPage <= 1}
            onClick={() => setCurrentPage((p) => Math.max(1, Math.min(p, totalPages) - 1))}
            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="font-bold text-slate-700 px-2">
            Page {safeCurrentPage} of {totalPages}
          </span>
          <button
            type="button"
            disabled={safeCurrentPage >= totalPages}
            onClick={() => setCurrentPage((p) => Math.min(totalPages, Math.min(p, totalPages) + 1))}
            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40 disabled:pointer-events-none transition-colors cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
