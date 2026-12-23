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
      'rounded-2xl border border-black/[0.06] bg-white shadow-[0_2px_12px_rgba(0,0,0,0.04)]',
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
  <div className={cn('border-b border-black/[0.06] px-4 py-3.5 sm:px-5 sm:py-4', className)} {...props}>
    {children}
  </div>
);

export const CardTitle: React.FC<React.HTMLAttributes<HTMLHeadingElement>> = ({
  className,
  children,
  ...props
}) => (
  <h3 className={cn('text-[15px] font-semibold tracking-tight text-[#1D1D1F]', className)} {...props}>
    {children}
  </h3>
);

export const CardContent: React.FC<React.HTMLAttributes<HTMLDivElement>> = ({
  className,
  children,
  ...props
}) => (
  <div className={cn('p-4 sm:p-5', className)} {...props}>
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
      'bg-[#16A34A] text-white hover:bg-[#15803D] focus:ring-[#16A34A] shadow-sm',
    secondary:
      'bg-[#16A34A]/10 text-[#15803D] hover:bg-[#16A34A]/15 focus:ring-[#16A34A]',
    outline:
      'border border-black/10 bg-white text-[#1D1D1F] hover:bg-[#F5F5F7] shadow-[0_1px_2px_rgba(0,0,0,0.03)]',
    danger: 'bg-[#FF3B30] text-white hover:bg-[#E03127] focus:ring-[#FF3B30] shadow-sm',
    ghost: 'text-[#6E6E73] hover:bg-black/[0.04] hover:text-[#1D1D1F]',
  };
  const sizes = {
    sm: 'px-3.5 py-2 text-xs min-h-[34px]',
    md: 'px-4 py-2.5 text-sm min-h-[42px]',
    lg: 'px-5 py-3.5 text-[15px] min-h-[48px]',
  };
  return (
    <button
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-xl font-semibold tracking-tight transition-all duration-150 active:scale-[0.97] focus:outline-none focus:ring-2 focus:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-45',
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
      cls: 'bg-[#34C759]/12 text-[#1B7A34] border-[#34C759]/25',
      dot: 'bg-[#34C759]',
    },
    amber: {
      label: 'AMBER',
      cls: 'bg-[#FF9500]/12 text-[#B25E00] border-[#FF9500]/25',
      dot: 'bg-[#FF9500]',
    },
    red: {
      label: 'RED',
      cls: 'bg-[#FF3B30]/12 text-[#C92117] border-[#FF3B30]/25',
      dot: 'bg-[#FF3B30]',
    },
  }[status];

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border font-bold tracking-wide',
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
      cls: 'bg-[#F5F5F7] text-[#6E6E73] border-black/10',
      icon: <CloudOff className="h-3 w-3" />,
    },
    waiting_to_sync: {
      label: 'Waiting to sync',
      cls: 'bg-[#FF9500]/12 text-[#B25E00] border-[#FF9500]/25',
      icon: <Clock className="h-3 w-3" />,
    },
    synchronized: {
      label: 'Synchronized',
      cls: 'bg-[#34C759]/12 text-[#1B7A34] border-[#34C759]/25',
      icon: <CheckCircle2 className="h-3 w-3" />,
    },
    sync_failed: {
      label: 'Sync failed',
      cls: 'bg-[#FF3B30]/12 text-[#C92117] border-[#FF3B30]/25',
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
}> = ({ pendingCount, isSyncing, isOnline, onSync }) => {
  if (pendingCount === 0 && !isSyncing) return null;
  return (
    <button
      type="button"
      onClick={onSync}
      disabled={!isOnline || isSyncing}
      className="inline-flex items-center gap-1.5 rounded-full border border-[#FF9500]/30 bg-[#FF9500]/10 px-3 py-1.5 text-xs font-semibold text-[#B25E00] transition-all active:scale-95 disabled:opacity-45"
      title={isOnline ? 'Sync pending offline records' : 'Offline — waiting for connectivity'}
    >
      <RefreshCw className={cn('h-3.5 w-3.5 text-[#FF9500]', isSyncing && 'animate-spin')} />
      <span>{isSyncing ? 'Syncing...' : `Sync (${pendingCount})`}</span>
    </button>
  );
};
