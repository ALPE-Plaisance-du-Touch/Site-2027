import { describe, expect, it } from 'vitest';
import { ApiError } from '../errors.js';
import { normalisePath, sourceOf, targetOf } from './redirects.js';

const codeOf = (run: () => unknown) => {
  try {
    run();
  } catch (error) {
    return error instanceof ApiError ? error.code : 'other';
  }
  return 'accepted';
};

describe('redirect addresses', () => {
  it('compare by path only, decoded, in lower case, without a final slash', () => {
    for (const address of [
      '/lassociation/lequipe-alpe/',
      '/LASSOCIATION/lequipe-alpe',
      '/lassociation/lequipe-alpe//?utm=x#haut',
      'https://alpe-plaisance.org/lassociation/lequipe-alpe/',
      'http://www.alpe-plaisance.org/lassociation/lequipe-alpe',
    ]) {
      expect(normalisePath(address)).toBe('/lassociation/lequipe-alpe');
    }
    expect(normalisePath('/%C3%89cole/')).toBe('/école');
    expect(normalisePath('/')).toBe('/');
  });

  it('refuse what is not a path', () => {
    for (const address of ['lassociation', '//other.example/x', '/%E0%A4%A', '/a b', 'https://']) {
      expect(normalisePath(address)).toBeNull();
    }
  });

  it('never redirect the home page, the API, the frontend files or the administration', () => {
    for (const source of ['/', '/api', '/api/public/news', '/_next/static/x.js', '/admin', '/ADMIN/comptes/']) {
      expect(codeOf(() => sourceOf(source))).toBe('reserved_source');
    }
    expect(sourceOf('/administratif')).toBe('/administratif');
    expect(sourceOf('/apiculture/')).toBe('/apiculture');
  });

  it('lead to a path of the site, query kept, or to an https address', () => {
    expect(targetOf('/Association/Equipe/')).toEqual({ target: '/association/equipe', path: '/association/equipe' });
    expect(targetOf('/agenda?action=bourse')).toEqual({ target: '/agenda?action=bourse', path: '/agenda' });
    expect(targetOf('https://www.helloasso.com/associations/alpe').path).toBeNull();
    expect(codeOf(() => targetOf('http://example.org/x'))).toBe('insecure_target');
    expect(codeOf(() => targetOf('javascript:alert(1)'))).toBe('insecure_target');
    expect(codeOf(() => targetOf('//example.org/x'))).toBe('invalid_target');
    expect(codeOf(() => targetOf('association'))).toBe('invalid_target');
  });
});
