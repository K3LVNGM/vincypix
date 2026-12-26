/**
 * CLIENT REVIEWS
 * Only real ones, with the client's permission. The section stays hidden while this list is empty.
 * Example:
 *   { quote: l('…', '…'), name: 'Client name', about: l('Wedding, Moshi', 'Harusi, Moshi') },
 */
import type { L } from './packages';

export type Review = { quote: L; name: string; about: L };
export const reviews: Review[] = [];
