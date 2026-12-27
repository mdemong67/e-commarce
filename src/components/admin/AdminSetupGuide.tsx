import React from 'react';
import { useShop } from '../../context/ShopContext';
import { isSuperAdminUser } from '../../utils/rbac';
import {
  Code,
  Server,
  Database,
  Terminal,
  Layers,
  Sparkles,
  ShieldCheck,
  Download,
} from 'lucide-react';

interface AdminSetupGuideProps {
  onExportBackup?: () => void;
  isExportingBackup?: boolean;
}

export const AdminSetupGuide: React.FC<AdminSetupGuideProps> = ({
  onExportBackup,
  isExportingBackup = false,
}) => {
  const { can, adminUser } = useShop();

  const canExportBackup =
    Boolean(onExportBackup) &&
    can('site_settings', 'export') &&
    (isSuperAdminUser(adminUser) || (adminUser?.hierarchyLevel ?? 0) >= 80);

  return (
    <div className="space-y-6 sm:space-y-8 w-full">
      <div className="bg-gradient-to-r from-slate-900 via-blue-950 to-indigo-900 rounded-2xl p-4 sm:p-6 md:p-8 text-white space-y-3 shadow-xl border border-slate-800">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/20 text-blue-300 border border-blue-400/30 text-xs font-bold uppercase">
          <Sparkles className="w-3.5 h-3.5" /> Production Architecture Blueprint
        </div>
        <h1 className="text-xl sm:text-3xl font-bold">UniqDrop System Architecture & API Reference</h1>
        <p className="text-slate-300 text-xs sm:text-sm max-w-2xl leading-relaxed">
          Full-stack e-commerce platform powered by React 19, TypeScript, Tailwind CSS, Express.js API, Supabase PostgreSQL with Row-Level Security (RLS), and granular 13-module RBAC.
        </p>
      </div>

      {/* Tech Stack Specs */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-2">
          <div className="flex items-center gap-2 text-blue-600 font-bold text-sm">
            <Server className="w-4 h-4" /> Express REST API
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Centralized Node.js/Express server handling catalog, orders, courier webhooks, payment gateways, fraud guard, and admin RBAC endpoints.
          </p>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-2">
          <div className="flex items-center gap-2 text-emerald-600 font-bold text-sm">
            <Database className="w-4 h-4" /> Supabase PostgreSQL
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Cloud PostgreSQL persistence with Row-Level Security (RLS), immutable audit logs, and automatic background synchronization with local failover cache.
          </p>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-2">
          <div className="flex items-center gap-2 text-violet-600 font-bold text-sm">
            <ShieldCheck className="w-4 h-4" /> RBAC & Session Security
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            HMAC-SHA256 signed admin tokens backed by a strict server-side session allowlist, scrypt password hashing, rate limiting, and instant session revocation.
          </p>
        </div>

        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-2">
          <div className="flex items-center gap-2 text-indigo-600 font-bold text-sm">
            <Layers className="w-4 h-4" /> Global ShopContext
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Central React state provider coordinating storefront cart, wishlist, live orders, permission checks, and automatic token injection.
          </p>
        </div>
      </div>

      {/* API Endpoints Catalog */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6 shadow-xs space-y-4">
        <h3 className="font-extrabold text-slate-900 text-base flex items-center gap-2">
          <Code className="w-5 h-5 text-blue-600" /> Core API Endpoints Reference
        </h3>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-sans font-bold uppercase">
                <th className="p-3">Method</th>
                <th className="p-3">Endpoint</th>
                <th className="p-3">Auth / RBAC</th>
                <th className="p-3">Description</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium">
              <tr>
                <td className="p-3 text-emerald-600 font-bold">GET</td>
                <td className="p-3 font-mono font-semibold text-slate-900">/api/products</td>
                <td className="p-3 text-slate-500">Public</td>
                <td className="p-3 text-slate-600">Fetch active catalog products with filtering & sorting</td>
              </tr>
              <tr>
                <td className="p-3 text-blue-600 font-bold">POST</td>
                <td className="p-3 font-mono font-semibold text-slate-900">/api/orders</td>
                <td className="p-3 text-slate-500">Public (Fraud-Guarded)</td>
                <td className="p-3 text-slate-600">Submit customer order with shipping & payment info</td>
              </tr>
              <tr>
                <td className="p-3 text-emerald-600 font-bold">GET</td>
                <td className="p-3 font-mono font-semibold text-slate-900">/api/orders/track?orderId=...</td>
                <td className="p-3 text-slate-500">Public</td>
                <td className="p-3 text-slate-600">Track live order status by Order ID or phone number</td>
              </tr>
              <tr>
                <td className="p-3 text-emerald-600 font-bold">GET</td>
                <td className="p-3 font-mono font-semibold text-slate-900">/api/admin/staff</td>
                <td className="p-3 text-slate-500 font-mono text-[11px]">staff_roles:view</td>
                <td className="p-3 text-slate-600">List employee staff accounts and active session counts</td>
              </tr>
              <tr>
                <td className="p-3 text-emerald-600 font-bold">GET</td>
                <td className="p-3 font-mono font-semibold text-slate-900">/api/admin/roles</td>
                <td className="p-3 text-slate-500 font-mono text-[11px]">staff_roles:view</td>
                <td className="p-3 text-slate-600">Fetch default and custom RBAC role definitions</td>
              </tr>
              <tr>
                <td className="p-3 text-emerald-600 font-bold">GET</td>
                <td className="p-3 font-mono font-semibold text-slate-900">/api/admin/audit-logs</td>
                <td className="p-3 text-slate-500 font-mono text-[11px]">staff_roles / site_settings:view</td>
                <td className="p-3 text-slate-600">Query immutable security and administrative audit trail</td>
              </tr>
              <tr>
                <td className="p-3 text-emerald-600 font-bold">GET</td>
                <td className="p-3 font-mono font-semibold text-slate-900">/api/admin/system-diagnostics</td>
                <td className="p-3 text-slate-500 font-mono text-[11px]">site_settings:view</td>
                <td className="p-3 text-slate-600">Live Node.js health, memory heap, and Supabase latency ping</td>
              </tr>
              <tr>
                <td className="p-3 text-blue-600 font-bold">POST</td>
                <td className="p-3 font-mono font-semibold text-slate-900">/api/admin/sync-supabase</td>
                <td className="p-3 text-slate-500 font-mono text-[11px]">site_settings:edit</td>
                <td className="p-3 text-slate-600">Push full store dataset to Supabase PostgreSQL</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Deployment & Environment Setup */}
      <div className="bg-slate-900 text-white rounded-2xl p-4 sm:p-6 shadow-xl space-y-4">
        <h3 className="font-extrabold text-base flex items-center gap-2 text-amber-300">
          <Terminal className="w-5 h-5" /> Build & Deployment Commands
        </h3>

        <div className="bg-slate-950 p-3.5 sm:p-4 rounded-xl border border-slate-800 text-xs text-emerald-400 space-y-2 font-mono">
          <p className="text-slate-500"># Start server in development mode (Express + Vite HMR)</p>
          <p>npm run dev</p>

          <p className="text-slate-500 pt-2"># Build production bundle (Sitemap + Vite SPA + ESBuild Server)</p>
          <p>npm run build</p>

          <p className="text-slate-500 pt-2"># Start production Node.js server (Render / VPS)</p>
          <p>npm start</p>
        </div>

        {canExportBackup && (
          <div className="pt-2 flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={isExportingBackup}
              onClick={onExportBackup}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs sm:text-sm transition-all cursor-pointer disabled:opacity-50"
            >
              <Download className="w-4 h-4" />
              <span>{isExportingBackup ? 'Exporting Backup...' : 'Export Sanitized Backup (.json)'}</span>
            </button>
            <span className="text-xs text-slate-400">
              Downloads a credential-stripped JSON snapshot authenticated via Bearer header.
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
