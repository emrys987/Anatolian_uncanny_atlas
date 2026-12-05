import { portraitAssetPathForRecord } from '../../data/portraitAssets';

interface PortraitArtworkProps {
  recordId: string;
  className: string;
  onLoad?: (width: number, height: number) => void;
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
      data-record-id={recordId}
      decoding="async"
      onError={onError}
      onLoad={(event) => onLoad?.(event.currentTarget.naturalWidth, event.currentTarget.naturalHeight)}
      src={src}
    />
  );
}
