import React, { useId } from 'react';

interface SparklineProps {
  data: number[];
  width?: number | string;
  height?: number;
  color?: string;
  isUp?: boolean;
  strokeWidth?: number;
  showGradient?: boolean;
  showDot?: boolean;
  smooth?: boolean;
  className?: string;
}

export const Sparkline: React.FC<SparklineProps> = ({
  data,
  width = 80,
  height = 28,
  color,
  isUp,
  strokeWidth = 2,
  showGradient = true,
  showDot = true,
  smooth = true,
  className = '',
}) => {
  const gradientId = useId();

  if (!data || data.length < 2) {
    return <div style={{ width: typeof width === 'number' ? `${width}px` : width, height: `${height}px` }} className={`opacity-10 ${className}`} />;
  }

  // Filter out non-numeric values
  const cleanData = data.filter((v) => v !== undefined && v !== null && !isNaN(v));
  if (cleanData.length < 2) return null;

  // Determine line color if not explicitly provided
  // In Korean finance style: rose/red is UP (#f43f5e), blue is DOWN (#38bdf8 or #60a5fa)
  const isTrendUp = isUp !== undefined ? isUp : cleanData[cleanData.length - 1] >= cleanData[0];
  const resolvedColor = color || (isTrendUp ? '#f43f5e' : '#38bdf8');

  const min = Math.min(...cleanData);
  const max = Math.max(...cleanData);
  const range = max - min === 0 ? 1 : max - min;

  const vbWidth = typeof width === 'number' ? width : 260;
  const paddingY = 4;
  const usableHeight = height - paddingY * 2;

  // Generate coordinates
  const points = cleanData.map((val, idx) => {
    const x = (idx / (cleanData.length - 1)) * vbWidth;
    const y = height - paddingY - ((val - min) / range) * usableHeight;
    return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) };
  });

  // Construct SVG path (Smooth Bezier curve)
  let pathD = '';
  if (smooth && points.length > 2) {
    pathD = `M ${points[0].x},${points[0].y}`;
    for (let i = 1; i < points.length; i++) {
      const prev = points[i - 1];
      const cur = points[i];
      const midX = (prev.x + cur.x) / 2;
      pathD += ` C ${midX},${prev.y} ${midX},${cur.y} ${cur.x},${cur.y}`;
    }
  } else {
    pathD = points.reduce((acc, pt, i) => {
      return i === 0 ? `M ${pt.x},${pt.y}` : `${acc} L ${pt.x},${pt.y}`;
    }, '');
  }

  // Fill area path down to base
  const areaD = `${pathD} L ${vbWidth},${height} L 0,${height} Z`;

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
      <defs>
        <linearGradient id={gradientId} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor={resolvedColor} stopOpacity={0.35} />
          <stop offset="85%" stopColor={resolvedColor} stopOpacity={0.05} />
          <stop offset="100%" stopColor={resolvedColor} stopOpacity={0.0} />
        </linearGradient>
      </defs>

      {/* Subtle area gradient below the line */}
      {showGradient && <path d={areaD} fill={`url(#${gradientId})`} />}

      {/* Main Sparkline Stroke */}
      <path
        d={pathD}
        fill="none"
        stroke={resolvedColor}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Active End Dot */}
      {showDot && typeof width === 'number' && (
        <>
          <circle cx={lastPoint.x} cy={lastPoint.y} r={strokeWidth * 1.6} fill={resolvedColor} opacity={0.3} />
          <circle cx={lastPoint.x} cy={lastPoint.y} r={strokeWidth * 0.9} fill={resolvedColor} />
        </>
      )}
    </svg>
  );
};
