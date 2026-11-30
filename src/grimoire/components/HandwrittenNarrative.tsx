interface HandwrittenNarrativeProps {
  summary: string;
}

function formatInline(text: string, paragraphIndex: number) {
  return text.split(/(\*\*[^*]+\*\*)/gu).map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return <strong key={`${paragraphIndex}-${index}`}>{part.slice(2, -2)}</strong>;
    }
    return part.split('\n').flatMap((line, lineIndex) =>
      lineIndex === 0
        ? [line]
        : [<br key={`${paragraphIndex}-${index}-${lineIndex}`} />, line],
    );
  });
}

export function HandwrittenNarrative({ summary }: HandwrittenNarrativeProps) {
  const paragraphs = summary.split(/\n\s*\n/u);

  return (
    <div className="handwritten-narrative" lang="tr">
      {paragraphs.map((paragraph, index) => (
        <p key={`${index}-${paragraph.slice(0, 18)}`}>{formatInline(paragraph, index)}</p>
      ))}
    </div>
  );
}
