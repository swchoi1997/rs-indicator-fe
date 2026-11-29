import React, { type ReactNode } from 'react';
import { Activity } from 'lucide-react';

interface EmptyStateProps {
  icon?: ReactNode;
  title?: string;
  description?: string;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title = '데이터가 없습니다.',
  description,
  className = 'py-16',
}) => {
  return (
    <div className={`flex flex-col items-center justify-center text-center select-none ${className}`}>
      {icon ? (
        <div className="mb-3 text-muted flex items-center justify-center">
          {icon}
        </div>
      ) : (
        <Activity className="w-7 h-7 text-muted mb-3 stroke-[1.5]" />
      )}
      <p className="text-sm font-medium text-ink tracking-tight">{title}</p>
      {description && <p className="text-xs text-muted mt-1 font-mono">{description}</p>}
    </div>
  );
};
