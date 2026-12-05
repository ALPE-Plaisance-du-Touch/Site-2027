import React, { useState } from 'react';

const alpeAvatarSizes = { sm: 32, md: 44, lg: 72, xl: 96 };

/** Portrait rond d'une personne. Sans photo, l'initiale du prénom sur aplat bleu profond. */
export function Avatar({ name, src, size = 'md', label, style, ...rest }) {
  const [failed, setFailed] = useState(false);
  const d = alpeAvatarSizes[size] || alpeAvatarSizes.md;
  const first = Array.from(String(name || '').trim())[0];
  const showPhoto = Boolean(src) && !failed;
  const a11y = label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': 'true' };
  return (
    <span {...a11y} style={{ display: 'inline-flex', flex: '0 0 auto', alignItems: 'center', justifyContent: 'center',
      width: d, height: d, borderRadius: 'var(--radius-circle)', overflow: 'hidden',
      background: showPhoto ? 'var(--surface-brand-soft)' : 'var(--surface-inverse)', color: 'var(--text-on-brand)',
      fontFamily: 'var(--font-display)', fontWeight: 'var(--weight-bold)', fontSize: Math.round(d * 0.45), lineHeight: 1,
      userSelect: 'none', ...style }} {...rest}>
      {showPhoto
        ? <img src={src} alt="" onError={() => setFailed(true)} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
        : first ? first.toLocaleUpperCase('fr') : <i className="fa-solid fa-user" aria-hidden="true" />}
    </span>
  );
}
