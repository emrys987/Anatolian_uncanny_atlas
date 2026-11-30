import { BookOpenText, MapPin, Sparkles } from 'lucide-react';
import type { ElementGroup } from '../elementGroups';

interface ElementPinProps {
  group: ElementGroup;
  onOpen: (trigger: HTMLButtonElement) => void;
}

const kindIcons = {
  character: Sparkles,
  place: MapPin,
  lexicon: BookOpenText,
} as const;

export function ElementPin({ group, onOpen }: ElementPinProps) {
  const KindIcon = kindIcons[group.kind];
  const storyLabel = group.stories.length === 1 ? '1 hikâye' : `${group.stories.length} hikâye`;
  const confidenceLabel = group.lowConfidence ? ', düşük güvenli' : '';

  return (
    <button
      aria-label={`${group.name}, ${storyLabel}${confidenceLabel}`}
      className={`element-pin element-pin--${group.kind}`}
      data-element-pin={group.elementId}
      onClick={(event) => onOpen(event.currentTarget)}
      type="button"
    >
      <span aria-hidden="true" className="element-pin__seal">
        <span className="element-pin__seal-ring" />
        <KindIcon aria-hidden="true" className="element-pin__icon" size={24} strokeWidth={1.4} />
        {group.lowConfidence ? <span className="element-pin__warning">!</span> : null}
      </span>
      <span className="element-pin__copy">
        <span className="element-pin__name">{group.name}</span>
        <span className="element-pin__meta">
          <span>{storyLabel}</span>
          {group.lowConfidence ? <span className="element-pin__confidence">Düşük güven</span> : null}
        </span>
        {group.aliases?.length ? (
          <span className="element-pin__alias">{group.aliases.join(' · ')}</span>
        ) : null}
      </span>
      <span aria-hidden="true" className="element-pin__mark">↗</span>
    </button>
  );
}
