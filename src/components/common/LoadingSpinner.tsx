import React from 'react';
import { Loader2 } from 'lucide-react';

interface LoadingSpinnerProps {
  message?: string;
  className?: string;
}

export const LoadingSpinner: React.FC<LoadingSpinnerProps> = ({
  message = '데이터를 가져오는 중입니다...',
  className = 'py-20',
}) => {
  return (
    <div className={`flex flex-col items-center justify-center text-center select-none ${className}`}>
      <Loader2 className="w-6 h-6 animate-spin text-ink mb-3 stroke-[1.5]" />
      <p className="text-xs sm:text-sm font-medium tracking-tight text-muted">{message}</p>
    </div>
  );
};
