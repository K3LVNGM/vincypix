/**
 * CLIENT REVIEWS
 * The ones below are samples, so each carries `sample: true` and the site labels it as a sample.
 * For a real review, with the client's permission, replace a sample and leave `sample` out:
 *   { quote: l('…', '…'), name: l('Client name', 'Client name'), about: l('Wedding, Moshi', 'Harusi, Moshi') },
 * The section is hidden while the list is empty.
 */
import type { L } from './packages';

const l = (en: string, sw: string): L => ({ en, sw });
const client = l('Client name', 'Jina la mteja');

export type Review = { quote: L; name: L; about: L; sample?: boolean };
export const reviews: Review[] = [
  {
    quote: l(
      'Vincy made us forget the camera was there. Every time we open the album we cry all over again.',
      'Vincy alitufanya tusahau kama kamera ipo. Kila tukifungua albamu tunalia upya kwa furaha.',
    ),
    name: client,
    about: l('wedding', 'harusi'),
    sample: true,
  },
  {
    quote: l(
      'It was the safari we had always dreamed of, and for once we are actually in the photos.',
      'Ilikuwa safari tuliyoiota siku zote, na kwa mara ya kwanza sisi wenyewe tuko kwenye picha.',
    ),
    name: client,
    about: l('safari', 'safari'),
    sample: true,
  },
  {
    quote: l(
      'Calm, professional and lovely to work with. Our whole team liked their portraits.',
      'Mtulivu, mtaalamu na mzuri kufanya kazi naye. Timu yetu yote ilipenda picha zao.',
    ),
    name: client,
    about: l('company portraits', 'picha za kampuni'),
    sample: true,
  },
];
