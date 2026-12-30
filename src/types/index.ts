/**
 * Shared type definitions for the All Surfaces Renewal and Repair site.
 */

export interface Service {
  /** Stable id: used for in-page anchors (/services#id) and ?service= on the quote form. */
  id: string;
  title: string;
  /** One-line summary for lists and cards. */
  short: string;
  /** Two-sentence description for the Services page. */
  long: string;
  points: string[];
  /**
   * A gallery job of this kind (an id in src/data/galleryItems.ts), shown as its
   * before and after side by side. Where there is none, `photo`.
   */
  job?: string;
  /** A real after-photo of this kind of job, if there is one (a file in /images/gallery). */
  photo?: {
    file: string;
    alt: string;
    /** Show only the lower part, close up: for a photo with words written across its middle. */
    cropLow?: boolean;
  };
}

export type GalleryCategory =
  | 'bathtub'
  | 'countertop'
  | 'sink'
  | 'bathroom'
  | 'repair'
  | 'other';

export interface GalleryItem {
  id: string;
  title: string;
  category: GalleryCategory;
  /**
   * The "before" image URL. Optional: finished-only showcase photos have none,
   * and render as a single photo labeled "Finished".
   */
  beforeImage?: string;
  afterImage: string;
  description?: string;
  /** Alt text for the photos. Rows from the dashboard have none, so they fall back to the title. */
  beforeAlt?: string;
  afterAlt?: string;
}

export interface Review {
  id: string;
  customerName: string;
  rating: number;
  text: string;
  source?: string;
  /** ISO timestamp from the reviews table, when known. */
  createdAt?: string;
}

export type PreferredContactMethod = 'phone' | 'email' | 'text';
