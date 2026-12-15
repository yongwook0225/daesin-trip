import { useEffect, useState } from 'react';
import type { City, Spot } from '../data/types';
import type { SkyPhase } from '../utils/timeAndSound';

/**
 * src/assets/spots/ 에 실제로 있는 사진만 빌드 때 모은다.
 * 없는 파일은 요청조차 하지 않으므로 404나 깨진 이미지가 생기지 않는다.
 */
const PHOTOS = import.meta.glob<string>('../assets/spots/**/*.{jpg,jpeg,png,webp,avif}', {
  eager: true,
  query: '?url',
  import: 'default',
});

const photoByKey = new Map(
  Object.entries(PHOTOS).map(([path, url]) => [path.replace(/^.*\/spots\//, '').replace(/\.\w+$/, ''), url]),
);

interface Props {
  spot: Spot;
  city: City;
  sky: SkyPhase;
  className?: string;
}

/** 3D로 찍은 풍경을 깔고, 사진이 정상적으로 열렸을 때만 그 위에 겹친다. */
export function SpotVisual({ spot, city, sky, className = '' }: Props) {
  const url = spot.image ? photoByKey.get(spot.image) : undefined;
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);
  const photoReady = url !== undefined && loadedUrl === url;

  const [shot, setShot] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    import('../three').then(
      (three) => {
        if (!cancelled) setShot(three.still(`${city.id}/${spot.id}/${sky}`, () => three.createPreview({ city, spot, sky })));
      },
      () => undefined,
    );
    return () => {
      cancelled = true;
    };
  }, [city, spot, sky]);

  return (
    <div className={`relative overflow-hidden ${className}`} style={{ background: 'linear-gradient(var(--sky-1), var(--sky-2) 55%, var(--sky-3))' }}>
      {shot && <img src={shot} alt={photoReady ? '' : `${spot.name} 풍경`} className="anim-rise absolute inset-0 size-full object-cover" />}
      {url && (
        <img
          key={url}
          src={url}
          alt={photoReady ? spot.name : ''}
          onLoad={() => setLoadedUrl(url)}
          onError={() => setLoadedUrl(null)}
          className={`absolute inset-0 size-full object-cover transition-opacity duration-500 ${photoReady ? 'opacity-100' : 'opacity-0'}`}
        />
      )}
    </div>
  );
}

export const hasPhoto = (image?: string): boolean => image !== undefined && photoByKey.has(image);
