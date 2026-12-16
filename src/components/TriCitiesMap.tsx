import { useId } from 'react';

/**
 * The place motif: the Tri-Cities triangle as flat SVG. Positions keep the real
 * layout (Kingsport north-west, Bristol north-east, Johnson City south) but it
 * is a schematic, not a scaled map, and shows no distances.
 */
const CITIES = [
  { name: 'Kingsport', x: 60, y: 130, lx: 52, ly: 106, anchor: 'start' },
  { name: 'Bristol', x: 324, y: 95, lx: 340, ly: 72, anchor: 'end' },
  { name: 'Johnson City', x: 210, y: 346, lx: 210, ly: 380, anchor: 'middle' },
] as const;

export function TriCitiesMap({ className = '' }: { className?: string }) {
  const uid = useId();
  const titleId = `${uid}-title`;
  const descId = `${uid}-desc`;
  return (
    <svg viewBox="0 0 400 400" role="img" aria-labelledby={`${titleId} ${descId}`} className={className}>
      <title id={titleId}>The Tri-Cities</title>
      <desc id={descId}>
        Schematic map: Kingsport to the north-west, Bristol to the north-east and Johnson City to the south, inside a
        dashed ring for the surrounding areas.
      </desc>
      <circle
        cx="198"
        cy="190"
        r="178"
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.45"
        strokeWidth="2"
        strokeDasharray="3 9"
      />
      <polygon
        points={CITIES.map((c) => `${c.x},${c.y}`).join(' ')}
        fill="currentColor"
        fillOpacity="0.08"
        stroke="currentColor"
        strokeOpacity="0.75"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      {CITIES.map((c) => (
        <g key={c.name}>
          <circle cx={c.x} cy={c.y} r="13" fill="currentColor" fillOpacity="0.18" />
          <circle cx={c.x} cy={c.y} r="6" fill="currentColor" />
          <text x={c.lx} y={c.ly} textAnchor={c.anchor} fill="currentColor" fontSize="19" fontWeight="600">
            {c.name}
          </text>
        </g>
      ))}
    </svg>
  );
}
