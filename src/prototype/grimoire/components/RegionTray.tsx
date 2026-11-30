import type { RegionId } from '../../../types/folklore';
import { regions } from '../../../data/regions';

interface RegionTrayProps {
  selectedRegion: RegionId;
  onSelect: (region: RegionId) => void;
}

export function RegionTray({ selectedRegion, onSelect }: RegionTrayProps) {
  return (
    <nav className="region-tray" aria-label="Bölge seçimi">
      {regions.map((region) => (
        <button
          aria-pressed={selectedRegion === region.id}
          className={`region-tab${selectedRegion === region.id ? ' is-selected' : ''}`}
          data-region-id={region.id}
          key={region.id}
          onClick={() => onSelect(region.id)}
          type="button"
        >
          <span className="region-tab__name">{region.name}</span>
          <span aria-hidden="true" className="region-tab__short">{region.shortName}</span>
        </button>
      ))}
    </nav>
  );
}
