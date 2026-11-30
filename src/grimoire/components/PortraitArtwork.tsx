import { portraitAssetPathForRecord } from '../../data/portraitAssets';

interface PortraitArtworkProps {
  recordId: string;
  className: string;
  onLoad?: () => void;
  onError?: () => void;
}

export function PortraitArtwork({ recordId, className, onLoad, onError }: PortraitArtworkProps) {
  const src = portraitAssetPathForRecord(recordId);
  if (!src) return null;

  return (
    <img
      alt=""
      aria-hidden="true"
      className={className}
      decoding="async"
      onError={onError}
      onLoad={onLoad}
      src={src}
    />
  );
}
