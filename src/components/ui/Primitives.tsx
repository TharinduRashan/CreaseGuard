import React from 'react';
import { CheckCircle2, Clock, CloudOff, AlertTriangle, RefreshCw } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ReadinessStatus, SyncStatus } from '@/types/domain';

export const Card: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  className,
  children,
  ...props
}) => (
  <div
    className={cn(
      'rounded-2xl border border-slate-200/70 bg-white shadow-[0_2px_10px_-2px_rgba(11,19,43,0.06)]',
      className
    )}
    {...props}
  >
    {children}
  </div>
);

export const CardHeader: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  className,
  children,
  ...props
}) => (
  <div className={cn('border-b border-slate-100/90 px-5 py-4', className)} {...props}>
    {children}
  </div>
);

export const CardTitle: React.FC<React.HTMLAttributes<HTMLHeadingElement>> = ({
  className,
  children,
  ...props
}) => (
  <h3 className={cn('text-[15px] font-semibold tracking-tight text-slate-900', className)} {...props}>
    {children}
  </h3>
);

export const CardContent: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  className,
  children,
  ...props
}) => (
  <div className={cn('p-5', className)} {...props}>
    {children}
  </div>
);

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  className,
  children,
  ...props
}) => {
  const variants = {
    primary:
      'bg-[#0B132B] text-white hover:bg-[#162347] focus:ring-cyan-500 shadow-sm',
    secondary:
      'bg-cyan-600 text-white hover:bg-cyan-700 focus:ring-cyan-500 shadow-sm',
    outline:
      'border border-slate-200 bg-white text-slate-800 hover:bg-slate-50 shadow-[0_1px_2px_rgba(0,0,0,0.03)]',
    danger: 'bg-red-600 text-white hover:bg-red-700 focus:ring-red-500 shadow-sm',
    ghost: 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900',
  };
  const sizes = {
    sm: 'px-3.5 py-2 text-xs min-h-[34px]',
    md: 'px-4 py-2.5 text-sm min-h-[42px]',
    lg: 'px-5 py-3.5 text-[15px] min-h-[48px]',
  };
  return (
    <button
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-xl font-semibold tracking-tight transition-all duration-150 active:scale-[0.97] focus:outline-none focus:ring-2 focus:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50',
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
};

export const ReadinessPill: React.FC<{
  status: ReadinessStatus;
  size?: 'sm' | 'md';
}> = ({ status, size = 'md' }) => {
  const config = {
    green: {
      label: 'GREEN',
      cls: 'bg-emerald-500/12 text-emerald-700 border-emerald-500/25',
      dot: 'bg-emerald-500',
    },
    amber: {
      label: 'AMBER',
      cls: 'bg-amber-500/12 text-amber-700 border-amber-500/25',
      dot: 'bg-amber-500',
    },
    red: {
      label: 'RED',
      cls: 'bg-red-500/12 text-red-700 border-red-500/25',
      dot: 'bg-red-500',
    },
  }[status];

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border font-bold tracking-wide backdrop-blur-sm',
        size === 'sm' ? 'px-2.5 py-0.5 text-[11px]' : 'px-3 py-1 text-xs',
        config.cls
      )}
    >
      <span className={cn('h-2 w-2 rounded-full', config.dot)} />
      {config.label}
    </span>
  );
};

export const SyncStatusBadge: React.FC<{ status?: SyncStatus }> = ({ status = 'synchronized' }) => {
  const map: Record<SyncStatus, { label: string; cls: string; icon: React.ReactNode }> = {
    saved_locally: {
      label: 'Saved locally',
      cls: 'bg-slate-100 text-slate-700 border-slate-200',
      icon: <CloudOff className="h-3 w-3" />,
    },
    waiting_to_sync: {
      label: 'Waiting to sync',
      cls: 'bg-amber-50 text-amber-800 border-amber-200',
      icon: <Clock className="h-3 w-3" />,
    },
    synchronized: {
      label: 'Synchronized',
      cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      icon: <CheckCircle2 className="h-3 w-3" />,
    },
    sync_failed: {
      label: 'Sync failed',
      cls: 'bg-red-50 text-red-700 border-red-200',
      icon: <AlertTriangle className="h-3 w-3" />,
    },
  };
  const cfg = map[status];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium',
        cfg.cls
      )}
    >
      {cfg.icon}
      {cfg.label}
    </span>
  );
};

export const SyncNowButton: React.FC<{
  pendingCount: number;
  isSyncing: boolean;
  isOnline: boolean;
  onSync: () => void;
}> = ({ pendingCount, isSyncing, isOnline, onSync }) => (
  <button
    type="button"
    onClick={onSync}
    disabled={!isOnline || isSyncing || pendingCount === 0}
    className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white/90 px-3 py-1.5 text-xs font-semibold text-slate-700 transition-all active:scale-95 hover:bg-slate-50 disabled:opacity-50"
    title={isOnline ? 'Sync pending offline records' : 'Offline — waiting for connectivity'}
  >
    <RefreshCw className={cn('h-3.5 w-3.5 text-cyan-600', isSyncing && 'animate-spin')} />
    <span>{pendingCount > 0 ? `Sync (${pendingCount})` : 'Synced'}</span>
  </button>
);
