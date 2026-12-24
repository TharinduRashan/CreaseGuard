import React from 'react';
import { cn } from '@/lib/utils';

export const CreaseGuardLogo: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 64 64"
    fill="none"
    className={cn('shrink-0', className)}
    aria-hidden="true"
  >
    <rect width="64" height="64" rx="16" fill="#16A34A" />
    <circle cx="32" cy="32" r="21.5" stroke="#FFFFFF" strokeWidth="4.2" />
    <circle cx="32" cy="32" r="15" fill="#FFFFFF" />
    <path
      d="M17.5 32C22.5 29.5 27.5 29.5 32 32C36.5 34.5 41.5 34.5 46.5 32"
      stroke="#16A34A"
      strokeWidth="2.6"
      strokeLinecap="round"
    />
  </svg>
);
