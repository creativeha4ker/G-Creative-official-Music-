import { Disc3 } from 'lucide-react';
import { useState } from 'react';

interface ArtworkImageProps {
  src: string;
  alt: string;
  className?: string;
  titleFallback?: string;
}

export function ArtworkImage({ src, alt, className = '', titleFallback }: ArtworkImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#18181D] via-[#101014] to-[#1D1708] text-[#D4AF37] ${className}`}
        aria-label={alt}
      >
        <Disc3 className="h-10 w-10 opacity-80" strokeWidth={1.5} />
        {titleFallback ? (
          <span className="mt-2 px-3 text-center text-xs font-medium text-zinc-400 line-clamp-1">
            {titleFallback}
          </span>
        ) : null}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover ${className}`}
    />
  );
}
