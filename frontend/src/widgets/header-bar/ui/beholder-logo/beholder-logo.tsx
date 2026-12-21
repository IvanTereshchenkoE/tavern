import { memo } from 'react';
import { BEHOLDER_CREST_SPRITE } from '@/entities/adventurer';

export const BeholderLogo = memo(function BeholderLogo() {
  return (
    <div className="pixel-crest-frame shrink-0" aria-hidden="true">
      <img
        src={BEHOLDER_CREST_SPRITE.src}
        alt=""
        width={52}
        height={52}
        decoding="async"
        className="pixel-sprite block size-[52px] aspect-square object-cover"
      />
    </div>
  );
});
