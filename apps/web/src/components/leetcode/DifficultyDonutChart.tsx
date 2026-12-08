import { useEffect, useId, useState } from 'react';
import type { LeetCodeDifficultyCountsDto } from '../../types/index.js';

interface DifficultyDonutChartProps {
  title: string;
  subtitle: string;
  counts: LeetCodeDifficultyCountsDto;
}

type DifficultyKey = 'low' | 'medium' | 'high';

interface DonutSegment {
  key: DifficultyKey;
  label: string;
  count: number;
  length: number;
  offset: number;
}

const RADIUS = 54;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

function buildSegments(counts: LeetCodeDifficultyCountsDto): DonutSegment[] {
  const entries: Array<{ key: DifficultyKey; label: string; count: number }> = [
    { key: 'low', label: 'Low', count: counts.low },
    { key: 'medium', label: 'Medium', count: counts.medium },
    { key: 'high', label: 'High', count: counts.high }
  ];

  if (counts.total <= 0) {
    return entries.map((entry) => ({
      ...entry,
      length: 0,
      offset: 0
    }));
  }

  let runningOffset = 0;
  return entries.map((entry) => {
    const length = (entry.count / counts.total) * CIRCUMFERENCE;
    const segment: DonutSegment = {
      ...entry,
      length,
      offset: runningOffset
    };
    runningOffset += length;
    return segment;
  });
}

export function DifficultyDonutChart({ title, subtitle, counts }: DifficultyDonutChartProps) {
  const svgTitleId = useId();
  const segments = buildSegments(counts);
  const [hoveredKey, setHoveredKey] = useState<DifficultyKey | null>(null);
  const [revealed, setRevealed] = useState(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );

  useEffect(() => {
    if (revealed) {
      return;
    }
    const frameId = window.requestAnimationFrame(() => {
      setRevealed(true);
    });
    return () => window.cancelAnimationFrame(frameId);
  }, [revealed]);

  const hoveredSegment = hoveredKey
    ? segments.find((segment) => segment.key === hoveredKey) ?? null
    : null;
  const centerValue = hoveredSegment ? hoveredSegment.count : counts.total;
  const centerLabel = hoveredSegment ? hoveredSegment.label : 'Solved';

  return (
    <figure className="donut-card">
      <div className="donut-card-head">
        <h2 className="donut-card-title">{title}</h2>
        <span className="donut-card-sub">{subtitle}</span>
      </div>

      <div className="donut-body">
        <div className="donut-ring-wrap">
          <svg
            className="donut-svg"
            viewBox="0 0 140 140"
            role="img"
            aria-labelledby={svgTitleId}
          >
            <title id={svgTitleId}>
              {`${title}: ${counts.total} solved (${counts.low} Low, ${counts.medium} Medium, ${counts.high} High)`}
            </title>
            <circle
              className="donut-track"
              cx="70"
              cy="70"
              r={RADIUS}
              fill="none"
              strokeWidth="18"
            />
            {segments.map((segment) => {
              if (segment.count <= 0) {
                return null;
              }
              const stateClass =
                hoveredKey === segment.key
                  ? ' is-active'
                  : hoveredKey !== null
                    ? ' is-dimmed'
                    : '';
              return (
                <circle
                  key={segment.key}
                  className={`donut-seg donut-seg-${segment.key}${stateClass}`}
                  cx="70"
                  cy="70"
                  r={RADIUS}
                  fill="none"
                  strokeWidth="18"
                  transform="rotate(-90 70 70)"
                  onMouseEnter={() => setHoveredKey(segment.key)}
                  onMouseLeave={() => setHoveredKey(null)}
                  style={{
                    strokeDasharray: revealed
                      ? `${segment.length} ${CIRCUMFERENCE}`
                      : `0 ${CIRCUMFERENCE}`,
                    strokeDashoffset: revealed ? -segment.offset : 0
                  }}
                />
              );
            })}
          </svg>
          <div className="donut-center" aria-hidden="true">
            <span
              className={`donut-center-value${
                hoveredSegment ? ` is-status-${hoveredSegment.key}` : ''
              }`}
            >
              {centerValue}
            </span>
            <span className="donut-center-label">{centerLabel}</span>
          </div>
        </div>

        <figcaption className="donut-caption">
          <dl className="donut-legend">
            {segments.map((segment) => (
              <div
                key={segment.key}
                className={`donut-legend-row${hoveredKey === segment.key ? ' is-active' : ''}`}
                onMouseEnter={() => setHoveredKey(segment.key)}
                onMouseLeave={() => setHoveredKey(null)}
              >
                <dt className="donut-legend-term">
                  <span
                    className={`donut-swatch donut-swatch-${segment.key}`}
                    aria-hidden="true"
                  />
                  {segment.label}
                </dt>
                <dd className="donut-legend-val">{segment.count}</dd>
              </div>
            ))}
          </dl>
        </figcaption>
      </div>
    </figure>
  );
}
