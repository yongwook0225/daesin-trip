import { useEffect, useRef, useState } from 'react';
import { ArchiveModal } from './components/ArchiveModal';
import { ArrivalScreen } from './components/ArrivalScreen';
import { BottomBar } from './components/BottomBar';
import { DepartureScreen } from './components/DepartureScreen';
import { ExploreScreen } from './components/ExploreScreen';
import { FlightScreen } from './components/FlightScreen';
import { HomeScreen } from './components/HomeScreen';
import { SkyBackdrop } from './components/SkyBackdrop';
import { SummaryScreen } from './components/SummaryScreen';
import { TopBar } from './components/TopBar';
import { CITIES, getCity, getSpot } from './data/destinations';
import { useTripStore, type Trip } from './store/useTripStore';
import { legSound, spotSound } from './utils/soundscapes';
import { ambience, getLocalTime, getSkyPhase, type SkyPhase } from './utils/timeAndSound';
import { useNow } from './utils/useNow';

/** 하늘을 직접 골랐을 때 해와 달을 그릴 대표 시각 */
const SAMPLE_HOUR: Record<SkyPhase, number> = { dawn: 6, day: 12, dusk: 18.2, night: 23 };

function sceneSound(trip: Trip | null): string {
  switch (trip?.phase) {
    case 'IN_FLIGHT':
      return 'cabin';
    case 'EXPLORING':
      if (trip.transit) return legSound(trip.transit.leg, getCity(trip.cityId));
      return spotSound(getSpot(getCity(trip.cityId), trip.log.at(-1)!.spotId));
    case 'SUMMARY':
      return 'cafe';
    default:
      return 'airport';
  }
}

export function App() {
  const trip = useTripStore((s) => s.trip);
  const settings = useTripStore((s) => s.settings);
  const [browsingCityId, setBrowsingCityId] = useState(CITIES[0].id);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const now = useNow(20_000);

  const cityId = trip?.cityId ?? browsingCityId;
  const local = getLocalTime(now, getCity(cityId).utcOffset);
  const sky = settings.sky === 'auto' ? getSkyPhase(local.hour) : settings.sky;
  const hour = settings.sky === 'auto' ? local.hour + local.minute / 60 : SAMPLE_HOUR[settings.sky];

  /* 소리 */
  const scene = sceneSound(trip);
  useEffect(() => ambience.setVolume(settings.volume), [settings.volume]);
  useEffect(() => ambience.setScene(scene, sky === 'night'), [scene, sky]);
  useEffect(() => ambience.setEnabled(settings.sound), [settings.sound]);
  useEffect(() => {
    // 손가락은 누를 때가 아니라 뗄 때만 사용자 조작으로 인정된다.
    const GESTURES = ['pointerup', 'touchend', 'click', 'keydown'];
    const unlock = () => ambience.unlock();
    const onVisible = () => ambience.setVisible(!document.hidden);
    GESTURES.forEach((type) => window.addEventListener(type, unlock, true));
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      GESTURES.forEach((type) => window.removeEventListener(type, unlock, true));
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  /* 장면이 바뀌면 맨 위로 올리고 초점을 본문으로 옮긴다. */
  const mainRef = useRef<HTMLElement>(null);
  const screenKey = `${trip?.phase ?? 'IDLE'}:${trip?.log.length ?? 0}:${trip?.transit ? 'transit' : ''}`;
  const previousKey = useRef(screenKey);
  useEffect(() => {
    if (previousKey.current === screenKey) return;
    previousKey.current = screenKey;
    window.scrollTo({ top: 0 });
    mainRef.current?.focus({ preventScroll: true });
  }, [screenKey]);

  // 비행과 여행지 안에서는 3D 장면이 화면을 가득 채운다.
  const immersive = trip?.phase === 'IN_FLIGHT' || trip?.phase === 'EXPLORING';

  return (
    <div data-sky={sky} className={`relative isolate flex flex-col text-fg ${immersive ? 'h-dvh overflow-hidden' : 'min-h-dvh'}`}>
      {!immersive && <SkyBackdrop sky={sky} hour={hour} />}
      <TopBar cityId={cityId} onOpenArchive={() => setArchiveOpen(true)} />
      <main ref={mainRef} tabIndex={-1} className={immersive ? 'relative min-h-0 flex-1' : 'mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10'}>
        {!trip && <HomeScreen cityId={browsingCityId} sky={sky} onSelectCity={setBrowsingCityId} />}
        {trip?.phase === 'DEPARTURE' && <DepartureScreen trip={trip} />}
        {trip?.phase === 'IN_FLIGHT' && <FlightScreen trip={trip} sky={sky} sound={scene} />}
        {trip?.phase === 'ARRIVED' && <ArrivalScreen trip={trip} />}
        {trip?.phase === 'EXPLORING' && <ExploreScreen trip={trip} sky={sky} sound={scene} />}
        {trip?.phase === 'SUMMARY' && <SummaryScreen trip={trip} onOpenArchive={() => setArchiveOpen(true)} />}
      </main>
      {!immersive && <BottomBar scene={scene} />}
      {archiveOpen && <ArchiveModal onClose={() => setArchiveOpen(false)} />}
    </div>
  );
}
