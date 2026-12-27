import React from 'react';
import { ShieldAlert, ArrowLeft, Lock } from 'lucide-react';
import { AdminBadge } from './AdminBadge';

interface AccessDenied403Props {
  roleName?: string;
  requiredModule?: string;
  requiredAction?: string;
  attemptedPath?: string;
  onGoBack?: () => void;
}

export const AccessDenied403: React.FC<AccessDenied403Props> = ({
  roleName = 'Staff',
  requiredModule,
  requiredAction = 'view',
  attemptedPath,
  onGoBack,
}) => {
  return (
    <div className="w-full min-h-[62vh] flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-lg bg-white rounded-3xl border border-slate-200/80 shadow-sm p-6 sm:p-8 text-center space-y-5">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-rose-50 border border-rose-100 text-rose-600 flex items-center justify-center">
          <ShieldAlert className="w-7 h-7" />
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-center gap-2">
            <AdminBadge variant="danger">HTTP 403 Forbidden</AdminBadge>
            <AdminBadge variant="neutral">{roleName}</AdminBadge>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
            Access Denied
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 leading-relaxed max-w-md mx-auto">
            Your current role does not have permission to access this area. Contact your Super Admin if you believe this is a mistake.
          </p>
        </div>

        {(requiredModule || attemptedPath) && (
          <div className="bg-slate-50 border border-slate-200/70 rounded-2xl p-3.5 text-left space-y-1.5 text-xs">
            {requiredModule && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 font-medium flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-slate-400" />
                  Required Permission
                </span>
                <span className="font-bold text-slate-800 font-mono text-[11px] bg-white px-2 py-0.5 rounded-md border border-slate-200">
                  {requiredModule}:{requiredAction}
                </span>
              </div>
            )}
            {attemptedPath && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 font-medium">Requested Route</span>
                <span className="font-semibold text-slate-700 font-mono text-[11px] truncate max-w-[220px]">
                  {attemptedPath}
                </span>
              </div>
            )}
          </div>
        )}

        {onGoBack && (
          <div className="pt-1">
            <button
              type="button"
              onClick={onGoBack}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs transition-all cursor-pointer active:scale-[0.98]"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Return to Allowed Workspace</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
