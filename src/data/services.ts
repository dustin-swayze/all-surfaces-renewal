import type { Service } from '../types';

/**
 * The six services, in plain words (approved Dec 2026 prototype copy).
 * Held back until the owner confirms them: the old turnaround claims
 * ("next day", "1–2 days"), which the previous version of this file called
 * placeholder copy.
 *
 * `title` is what the quote form sends to /api/submit-quote as serviceType.
 *
 * `job`: the strongest before-and-after pair the gallery has for that kind of
 * work, with no words written on the photos and no view into the customer's
 * rooms. Left out for that reason: bathroom-01 (a scribbled arrow on the before),
 * bathroom-03 and sink-02 ("Before" and "After" written on them) and
 * countertop-02 (looks through a doorway into the living room).
 */
export const services: Service[] = [
  {
    id: 'bathtub-refinishing',
    title: 'Bathtub repair and refinishing',
    short: 'Chipped, stained or worn tubs repaired and given a new finish, without tearing one out.',
    long: 'We repair cracks, fill chips and apply a durable new finish over the tub you already have.',
    points: [
      'Chips, cracks and rust spots fixed first',
      'White, or a custom color',
      'A fraction of the cost of a replacement',
      'No demolition',
    ],
    job: 'bathtub-01',
  },
  {
    id: 'countertop-resurfacing',
    title: 'Countertop resurfacing',
    short: 'Tired laminate, cultured marble or tile counters given a new, sealed surface.',
    long: 'A durable coating is bonded over your existing counter, leaving a smooth, sealed finish made for daily use.',
    points: ['Easy-to-clean finish', 'Custom colors and patterns', 'No demolition'],
    job: 'countertop-01',
  },
  {
    id: 'sink-repair',
    title: 'Sink repair and refinishing',
    short: 'Chips and wear on porcelain, fiberglass and acrylic sinks, repaired and refinished.',
    long: 'Chips, cracks and surface wear on kitchen and bathroom sinks can be repaired. The finish is color-matched so the repair blends in.',
    points: ['Chip and crack repair', 'Color-matched finish', 'Porcelain, fiberglass and acrylic'],
    job: 'sink-01',
  },
  {
    id: 'bathroom-surface-restoration',
    title: 'Bathroom surface restoration',
    short: 'Tile surrounds, vanity tops and shower pans renewed, so the whole bathroom matches.',
    long: 'Tub, surround, vanity and fixtures refinished together, for one consistent look without a remodel.',
    points: ['Whole-bathroom refresh', 'Works with your existing tile and fixtures', 'Modern color options'],
    job: 'bathroom-02',
  },
  {
    id: 'chip-crack-repair',
    title: 'Chip, crack and stain repair',
    short: 'Spot repairs on tubs, counters, sinks and appliances when the rest of the surface is sound.',
    long: "When damage doesn't need a full refinish, a spot repair restores how it works and how it looks, for less.",
    points: ['Lower cost than a full refinish', 'Color-matched to the surface around it'],
    // No clean pair for spot repairs: the one repair job has "Before" and "After" written
    // across its photos, so only the finished bowl, below the word, shows.
    photo: {
      file: 'sink-02-after.jpg',
      alt: 'Close-up of a sink bowl after its chips were filled and the surface refinished',
      cropLow: true,
    },
  },
  {
    id: 'fiberglass-porcelain-repair',
    title: 'Fiberglass and porcelain repair',
    short: 'Repairs for fiberglass tub-shower units and porcelain fixtures, using the right materials for each.',
    long: 'Fiberglass and porcelain each need their own materials and technique. We use professional-grade products made for each one.',
    points: ['The right materials for each surface', 'A durable finish', "Restores strength where it's needed"],
  },
];
