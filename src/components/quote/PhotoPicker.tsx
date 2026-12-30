import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { PHOTO_LIMIT, shrinkPhoto, type ShrunkPhoto } from '../../lib/shrinkPhoto';

/**
 * Optional photos for a quote request. Refinishing is priced by eye, so a wide
 * shot and a close-up often save a visit. Photos are shrunk in the browser
 * (see lib/shrinkPhoto) as soon as they are picked; the form sends them as
 * JPEG data with the request.
 */
/** An iPhone HEIC/HEIF photo, by type or by name (Windows often gives HEIC files no type). */
function isHeic(f: File) {
  return /^image\/hei[cf]/i.test(f.type) || /\.hei[cf]$/i.test(f.name);
}

export function PhotoPicker({
  id,
  photos,
  onChange,
  onWork,
}: {
  id: string;
  photos: ShrunkPhoto[];
  onChange: (next: ShrunkPhoto[]) => void;
  /** Called with each batch's promise, so the form can wait for it before sending. */
  onWork: (job: Promise<unknown>) => void;
}) {
  const [note, setNote] = useState('');
  const [working, setWorking] = useState(0);
  const latest = useRef(photos);
  latest.current = photos;
  const input = useRef<HTMLInputElement>(null);
  const removed = useRef(false);

  // After a removal, keep keyboard focus in the field.
  useEffect(() => {
    if (removed.current) {
      removed.current = false;
      input.current?.focus();
    }
  }, [photos]);

  function onFiles(e: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = ''; // picking the same file again still fires change
    if (files.length === 0) return;
    const room = Math.max(0, PHOTO_LIMIT - latest.current.length);
    const take = files.slice(0, room);
    const skipped = files.length - take.length;
    setWorking((n) => n + take.length);
    setNote(take.length === 1 ? 'Getting your photo ready…' : `Getting ${take.length} photos ready…`);
    const job = Promise.allSettled(take.map((f) => shrinkPhoto(f))).then((results) => {
      const ok = results.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
      const failed = take.filter((_, i) => results[i].status === 'rejected');
      const heic = failed.filter(isHeic).length;
      const bad = failed.length - heic;
      const next = [...latest.current, ...ok].slice(0, PHOTO_LIMIT);
      latest.current = next;
      onChange(next);
      setWorking((n) => n - take.length);
      const parts = [`${next.length} of ${PHOTO_LIMIT} photos added.`];
      if (heic > 0)
        parts.push(
          `${heic === 1 ? 'One photo is' : `${heic} photos are`} in the iPhone’s HEIC format, which this browser can’t open. Add a screenshot of ${heic === 1 ? 'it' : 'them'} instead, or send from Safari on the iPhone.`,
        );
      if (bad === 1) parts.push('One file could not be opened as a photo. A JPEG or a screenshot works.');
      if (bad > 1) parts.push(`${bad} files could not be opened as photos. JPEGs or screenshots work.`);
      if (skipped > 0) parts.push(`Only ${PHOTO_LIMIT} fit, so ${skipped} ${skipped === 1 ? 'was' : 'were'} left out.`);
      setNote(parts.join(' '));
    });
    onWork(job);
  }

  function remove(photoId: string, n: number) {
    const next = latest.current.filter((p) => p.id !== photoId);
    latest.current = next;
    removed.current = true;
    onChange(next);
    setNote(`Photo ${n} removed. ${next.length} of ${PHOTO_LIMIT} photos added.`);
  }

  return (
    <div className="field">
      <p className="field-label" id={`${id}-label`}>
        Photos (optional)
      </p>
      <p className="field-hint" id={`${id}-hint`}>
        A wide shot and a close-up of the worst spot show us the job before we talk. Up to {PHOTO_LIMIT}.
      </p>
      {photos.length > 0 ? (
        <ul className="photo-list" aria-labelledby={`${id}-label`}>
          {photos.map((p, i) => (
            <li key={p.id}>
              <img src={p.thumb} width={p.thumbWidth} height={p.thumbHeight} alt={`Your photo ${i + 1}`} />
              <button type="button" className="photo-remove" onClick={() => remove(p.id, i + 1)}>
                Remove<span className="sr-only"> photo {i + 1}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {photos.length < PHOTO_LIMIT ? (
        <label className="photo-add" data-busy={working > 0 ? '' : undefined}>
          <input
            ref={input}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            className="sr-only"
            onChange={onFiles}
            aria-describedby={`${id}-hint ${id}-note`}
          />
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="M4 8h3l2-3h6l2 3h3v11H4z" strokeLinejoin="round" />
            <circle cx="12" cy="13" r="3.5" />
          </svg>
          {photos.length > 0 ? 'Add another photo' : 'Add photos'}
        </label>
      ) : null}
      <p id={`${id}-note`} className="field-hint" aria-live="polite">
        {note}
      </p>
    </div>
  );
}
