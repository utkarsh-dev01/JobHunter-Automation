import React from 'react';

type BadgeTone = 'success' | 'warning' | 'error' | 'secondary' | 'primary' | 'neutral';

interface StatusBadgeProps {
  label: string;
  tone?: BadgeTone;
  className?: string;
}

const TONE_CLASSES: Record<BadgeTone, string> = {
  success: 'bg-success-container text-on-success-container',
  warning: 'bg-warning-container text-on-warning-container',
  error: 'bg-error-container text-on-error-container',
  secondary: 'bg-secondary-container text-on-secondary-container',
  primary: 'bg-primary-container text-on-primary-container',
  neutral: 'bg-surface-container-high text-on-surface-variant',
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  label,
  tone = 'neutral',
  className = '',
}) => {
  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-label text-label-sm whitespace-nowrap shrink-0 ${TONE_CLASSES[tone]} ${className}`}
    >
      {label}
    </span>
  );
};

export function getJobStatusTone(status: string): BadgeTone {
  switch (status) {
    case 'Extracted':
    case 'Email Sent':
      return 'success';
    case 'Pending Email':
      return 'warning';
    case 'New Match':
      return 'secondary';
    default:
      return 'neutral';
  }
}

export function getActivityStatusTone(status: string): BadgeTone {
  switch (status) {
    case 'Success':
      return 'success';
    case 'Pending':
      return 'warning';
    case 'Failed':
      return 'error';
    default:
      return 'neutral';
  }
}
