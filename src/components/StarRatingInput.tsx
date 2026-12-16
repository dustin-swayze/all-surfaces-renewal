import { useId, useState } from 'react';

interface StarRatingInputProps {
  value: number; // 0 = unselected, 1-5 = selected
  onChange: (rating: number) => void;
  'aria-invalid'?: boolean;
  'aria-describedby'?: string;
}

/**
 * 1-5 star rating on native radios: arrow keys, Tab and screen readers work
 * without extra scripting. Selected/hovered stars are filled amber with a dark
 * outline, so the state is not carried by colour alone.
 */
export function StarRatingInput({
  value,
  onChange,
  'aria-invalid': invalid,
  'aria-describedby': describedBy,
}: StarRatingInputProps) {
  const uid = useId();
  const [hover, setHover] = useState(0);
  const display = hover || value;

  return (
    <fieldset
      className="m-0 min-w-0 border-0 p-0"
      aria-invalid={invalid ? true : undefined}
      aria-describedby={describedBy}
      onMouseLeave={() => setHover(0)}
    >
      <legend className="field-label">Your rating</legend>
      <div className="mt-1 flex items-center">
        {[1, 2, 3, 4, 5].map((n) => (
          <span key={n} className="contents">
            <input
              type="radio"
              id={`${uid}-${n}`}
              name="rating"
              value={n}
              checked={value === n}
              onChange={() => onChange(n)}
              className="sr-only peer"
            />
            <label
              htmlFor={`${uid}-${n}`}
              onMouseEnter={() => setHover(n)}
              className="flex h-11 w-11 cursor-pointer items-center justify-center rounded peer-focus-visible:outline peer-focus-visible:outline-[3px] peer-focus-visible:outline-offset-2 peer-focus-visible:outline-slate-900"
            >
              <svg viewBox="0 0 20 20" className={`h-8 w-8 stroke-slate-800 ${n <= display ? 'fill-[#d97706]' : 'fill-transparent'}`} strokeWidth="1.5" aria-hidden="true">
                <path
                  strokeLinejoin="round"
                  d="M10 2.5l2.472 5.013 5.528.803-4 3.9.944 5.508L10 15.09l-4.944 2.634.944-5.508-4-3.9 5.528-.803L10 2.5z"
                />
              </svg>
              <span className="sr-only">
                {n} {n === 1 ? 'star' : 'stars'}
              </span>
            </label>
          </span>
        ))}
        {value > 0 ? <span className="ml-3 font-semibold">{value} of 5</span> : null}
      </div>
    </fieldset>
  );
}
