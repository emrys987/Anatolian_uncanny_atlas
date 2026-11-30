import type { CSSProperties } from 'react';
import { useEffect, useState } from 'react';
import type { FolklorRecord } from '../types/folklore';

interface LivingArtworkProps {
  record: FolklorRecord;
  className?: string;
}

function stableHash(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function LivingArtwork({ record, className = '' }: LivingArtworkProps) {
  const [imageFailed, setImageFailed] = useState(false);
  useEffect(() => setImageFailed(false), [record.id]);
  const seed = stableHash(`${record.region}:${record.name}:${record.motifs.join('|')}`);
  const hills = Array.from({ length: 7 }, (_, index) => {
    const y = 145 + ((seed >>> (index * 3)) % 34);
    const peak = 170 + ((seed >>> (index * 4)) % 68);
    const x = index * 86 - 24;
    return `M${x} 245 Q${x + 42} ${peak} ${x + 85} ${y} Q${x + 124} ${peak + 35} ${x + 172} 245`;
  });
  const stars = Array.from({ length: 20 }, (_, index) => ({
    x: 16 + ((seed + index * 67) % 468),
    y: 16 + ((seed >>> (index % 17)) + index * 23) % 106,
    radius: index % 5 === 0 ? 2 : 1,
  }));
  const hue = (seed % 3) * 7;
  const style = { '--art-hue': `${hue}deg` } as CSSProperties;

  return (
    <div className={`living-art ${className}`} style={style}>
      {!imageFailed ? (
        <img className="living-art-image" src={`/art/${record.id}.webp`} alt={record.name} loading="lazy" decoding="async" onError={() => setImageFailed(true)} />
      ) : (
      <svg viewBox="0 0 500 250" preserveAspectRatio="xMidYMid slice" role="img" aria-label={`${record.region.replaceAll('-', ' ')} bölgesi ve motiflerinden türetilmiş soyut çizim`}>
        <defs>
          <radialGradient id={`aura-${record.id}`} cx="50%" cy="43%" r="56%">
            <stop offset="0" stopColor="#d2ab62" stopOpacity=".58" />
            <stop offset=".38" stopColor="#65aaa3" stopOpacity=".19" />
            <stop offset="1" stopColor="#051114" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`haze-${record.id}`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#0b2528" stopOpacity="0" />
            <stop offset="1" stopColor="#071417" stopOpacity=".9" />
          </linearGradient>
        </defs>
        <circle className="art-aura" cx="251" cy="111" r="113" fill={`url(#aura-${record.id})`} />
        {stars.map((star, index) => <circle className="art-star" style={{ '--star-delay': `${(index % 9) * -0.43}s` } as CSSProperties} key={index} cx={star.x} cy={star.y} r={star.radius} fill="#d9be83" opacity={index % 4 === 0 ? '.8' : '.35'} />)}
        <g className="art-orbit" fill="none" stroke="#b29a64" strokeOpacity=".24" strokeWidth=".8">
          <circle cx="252" cy="111" r="42" />
          <circle cx="252" cy="111" r="58" strokeDasharray="1 5" />
          <circle cx="252" cy="111" r="75" />
          <path d="M252 21V201M162 111H342M188 47l128 128M316 47L188 175" />
          <path d="M215 111c0-21 16-38 37-38s37 17 37 38-16 38-37 38-37-17-37-38Z" />
        </g>
        <g fill="none" stroke="#729a91" strokeWidth="1.2" strokeOpacity=".58">
          {hills.map((path, index) => <path key={index} d={path} opacity={0.5 + (index % 3) * 0.12} />)}
        </g>
        <path className="art-haze" d="M0 189 Q94 169 168 192 T340 187 T500 180 V250H0Z" fill={`url(#haze-${record.id})`} />
        <g className="art-silhouette" fill="#071417" stroke="#c6a56a" strokeOpacity=".68" strokeWidth="1.3">
          <path d="M247 178c-3-18 3-35 1-50-2-12-14-21-9-34 5-11 14-17 13-30 12 8 14 20 11 30 12 7 17 17 13 31-4 12 1 32 4 53Z" />
          <path d="M238 177c-9-15-10-30-3-43M276 178c10-18 10-33 3-47" fill="none" />
        </g>
        <path d="M240 143 Q252 133 267 143" stroke="#d8bd80" strokeWidth="1" fill="none" opacity=".8" />
      </svg>
      )}
    </div>
  );
}
