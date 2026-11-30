import { useState } from 'react';
import type { FolklorRecord } from '../../../types/folklore';

interface SilverIllustrationProps {
  record: FolklorRecord;
  side: 'top' | 'bottom';
}

const imageExtensions = ['svg', 'webp'] as const;

export function SilverIllustration({ record, side }: SilverIllustrationProps) {
  const [imageIndex, setImageIndex] = useState(0);
  const [imageLoaded, setImageLoaded] = useState(false);
  const imageUrl = `/grimoire-art/${record.id}.${imageExtensions[imageIndex]}`;

  return (
    <figure
      aria-label={`${record.name} için gümüş kalem illüstrasyon alanı`}
      className={`silver-illustration silver-illustration--${side}${imageLoaded ? ' has-image' : ''}`}
    >
      {imageIndex < imageExtensions.length ? (
        <img
          alt=""
          className="silver-illustration__image"
          decoding="async"
          height="420"
          loading="lazy"
          onLoad={() => setImageLoaded(true)}
          onError={() => setImageIndex((current) => Math.min(current + 1, imageExtensions.length))}
          src={imageUrl}
          width="1200"
        />
      ) : null}
      <svg aria-hidden="true" className="silver-illustration__placeholder" fill="none" viewBox="0 0 500 180">
        <circle cx="250" cy="90" r="44" />
        <circle cx="250" cy="90" r="30" strokeDasharray="1.5 4" />
        <circle cx="250" cy="90" r="15" />
        <path d="M250 30v28m0 64v28m-60-60h28m64 0h28M208 48l20 20m44 44 20 20m0-84-20 20m-44 44-20 20" />
        <path d="m250 66 8 24-8 24-8-24 8-24Zm-55 24 17-4m76 4-17-4m-21-55 4 17m-4 76-4-17" />
        <path d="M126 90h42m164 0h42M250 9v10m0 142v10m-124-81h10m228 0h10" />
        <circle cx="126" cy="90" r="2" />
        <circle cx="374" cy="90" r="2" />
        <circle cx="250" cy="9" r="2" />
        <circle cx="250" cy="171" r="2" />
      </svg>
      {!imageLoaded ? <span className="silver-illustration__caption">gümüş kalem için ayrılmış alan</span> : null}
    </figure>
  );
}
