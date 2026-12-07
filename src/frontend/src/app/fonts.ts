import { Baloo_2, Nunito, Quicksand } from 'next/font/google';

// next/font downloads the files at build time and serves them from our own origin:
// no request ever reaches Google from a visitor's browser.
// `subsets` only says what to preload: French needs no more than `latin`, and the browser still
// fetches another subset when a name calls for it.
// The CSS variables are mapped onto the design system tokens in styles/foundations.css.

export const baloo = Baloo_2({
  subsets: ['latin'],
  display: 'swap',
  preload: false,
  variable: '--font-baloo',
});

export const quicksand = Quicksand({
  subsets: ['latin'],
  display: 'swap',
  preload: false,
  variable: '--font-quicksand',
});

export const nunito = Nunito({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-nunito',
});

export const fontVariables = [baloo.variable, quicksand.variable, nunito.variable].join(' ');
