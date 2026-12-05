import React from 'react';

export interface SparklineProps {
  data: number[];
  width?: number | string;
  height?: number;
  color?: string;
  isUp?: boolean;
  strokeWidth?: number;
  showGradient?: boolean; // Retained for backward-compat; area gradient slop strictly eliminated
  showDot?: boolean;
  smooth?: boolean; // Retained for backward-compat; cubic bezier slop strictly replaced by crisp linear segments
  className?: string;
}

export const Sparkline: React.FC<SparklineProps> = ({
  data,
  width = 80,
  height = 28,
  color,
  isUp,
  strokeWidth = 1.5,
  showGradient: _showGradient, // Intentionally unused: linearGradient slop eliminated
  showDot = false,
  smooth: _smooth, // Intentionally unused: monotone curve slop eliminated in favor of crisp linear segments
  className = '',
}) => {
  const placeholderStyle = {
    width: typeof width === 'number' ? `${width}px` : width,
    height: `${height}px`,
  };

  if (!data || data.length < 2) {
    return <div style={placeholderStyle} className={`opacity-10 ${className}`} />;
  }

  // Filter out non-numeric values
  const cleanData = data.filter((v) => typeof v === 'number' && !isNaN(v));
  if (cleanData.length < 2) {
    return <div style={placeholderStyle} className={`opacity-10 ${className}`} />;
  }

  // Determine line color if not explicitly provided
  // Korean financial market semantics: Rose/Red is UP (#f43f5e), Blue is DOWN (#3b82f6), Neutral is (#737373)
  const firstVal = cleanData[0];
  const lastVal = cleanData[cleanData.length - 1];
  const isTrendUp = isUp !== undefined ? isUp : lastVal > firstVal;
  const isTrendNeutral = isUp === undefined && lastVal === firstVal;

  const defaultColor = isTrendNeutral
    ? '#737373'
    : isTrendUp
      ? '#f43f5e'
      : '#3b82f6';

  const resolvedColor = color || defaultColor;

  const min = Math.min(...cleanData);
  const max = Math.max(...cleanData);
  const isFlat = max === min;
  const range = isFlat ? 1 : max - min;

  const vbWidth = typeof width === 'number' ? width : 260;
  const paddingY = 3;
  const usableHeight = Math.max(height - paddingY * 2, 1);

  // Generate crisp linear coordinates
  const points = cleanData.map((val, idx) => {
    const x = (idx / (cleanData.length - 1)) * vbWidth;
    const y = isFlat
      ? height / 2
      : height - paddingY - ((val - min) / range) * usableHeight;
    return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) };
  });

  // Construct SVG path (Crisp straight linear segments)
  const pathD = points.reduce((acc, pt, i) => {
    return i === 0 ? `M ${pt.x},${pt.y}` : `${acc} L ${pt.x},${pt.y}`;
  }, '');

  const lastPoint = points[points.length - 1];

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${vbWidth} ${height}`}
      preserveAspectRatio={typeof width === 'string' ? 'none' : 'xMidYMid meet'}
      className={`overflow-visible shrink-0 ${className}`}
      aria-hidden="true"
    >
      {/* Crisp Linear Trendline Stroke */}
      <path
        d={pathD}
        fill="none"
        stroke={resolvedColor}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />

      {/* Optional Crisp Terminal Dot (Flat, zero artificial glow/shadow) */}
      {showDot && typeof width === 'number' && (
        <circle
          cx={lastPoint.x}
          cy={lastPoint.y}
          r={Math.max(strokeWidth * 1.2, 2)}
          fill={resolvedColor}
        />
      )}
    </svg>
  );
};
