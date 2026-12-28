import { useState } from 'react';
import type { Img } from '../../features/content/api';

/** A real image when one exists; otherwise a branded placeholder, never a broken-image icon. */
export function RoomImage({ images, name, large }: { images: Img[]; name: string; large?: boolean }) {
  const [failed, setFailed] = useState(false);
  const first = images[0];
  if (!first || failed) {
    return (
      <div className={`img-placeholder${large ? ' large' : ''}`} role="img" aria-label={`Photo of ${name} coming soon`}>
        <span>{name}</span>
      </div>
    );
  }
  return <img className={`room-img${large ? ' large' : ''}`} src={first.url} alt={first.alt} loading="lazy" width={large ? 960 : 480} height={large ? 540 : 300} onError={() => setFailed(true)} />;
}
