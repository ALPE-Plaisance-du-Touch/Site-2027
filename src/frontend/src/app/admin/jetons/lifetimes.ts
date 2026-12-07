/** How long a token may last, in days. The API refuses more than a year. */
export const LIFETIMES = new Map([
  ['7', '7 jours'],
  ['30', '30 jours'],
  ['90', '90 jours'],
  ['180', '180 jours'],
  ['365', '1 an'],
]);
