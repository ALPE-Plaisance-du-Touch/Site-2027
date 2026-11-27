import { Baloo_2, Nunito, Quicksand } from 'next/font/google';

// next/font downloads the files at build time and serves them from our own origin:
// no request ever reaches Google from a visitor's browser.
// The CSS variables are mapped onto the design system tokens in styles/foundations.css.

export const baloo = Baloo_2({
  subsets: ['latin', 'latin-ext'],
  display: 'swap',
  variable: '--font-baloo',
});

export const quicksand = Quicksand({
  subsets: ['latin', 'latin-ext'],
  display: 'swap',
  variable: '--font-quicksand',
});

export const nunito = Nunito({
  subsets: ['latin', 'latin-ext'],
  display: 'swap',
  variable: '--font-nunito',
});

export const fontVariables = [baloo.variable, quicksand.variable, nunito.variable].join(' ');
