import { useMemo, useRef, useState, type ReactNode } from 'react';
import { choiceCost, getCity, getSpot, type Choice, type City, type Spot } from '../data/destinations';
import { useTripStore, type Trip } from '../store/useTripStore';
import { MODE_LABEL, duration, money } from '../utils/format';
import { spotStreet, type StreetPlace } from '../utils/street';
import { ambience, getLocalTime, getSkyPhase, isOpenNow, type SkyPhase } from '../utils/timeAndSound';
import { useNow } from '../utils/useNow';
import { SettingsPanel } from './BottomBar';
import { Receipt, StampMark } from './Docs';
import { Hud, HudMenu, HudTop, NamePlate } from './Hud';
import { ArrowIcon, CloseIcon, ModeIcon } from './Icons';
import { RouteLine } from './RouteLine';
import { SpotVisual, hasPhoto } from './SpotVisual';
import { TransitView } from './TransitView';
import { WalkStage, type WalkStageHandle } from './WalkStage';

interface Props {
  trip: Trip;
  sky: SkyPhase;
  sound: string;
}

export function ExploreScreen({ trip, sky, sound }: Props) {
  const city = getCity(trip.cityId);
  const spot = getSpot(city, trip.log.at(-1)!.spotId);
  const menu = (
    <HudMenu
      items={[
        { id: 'route', label: '노선도', content: <RouteLine trip={trip} city={city} />, wide: true },
        { id: 'settings', label: '설정', content: <SettingsPanel scene={sound} /> },
      ]}
    />
  );

  return trip.transit ? (
    <TransitView key={`${spot.id}-transit`} trip={trip} transit={trip.transit} city={city} sky={sky} menu={menu} />
  ) : (
    <SpotWalk key={spot.id} trip={trip} city={city} spot={spot} sky={sky} menu={menu} />
  );
}

/** 스팟 하나를 걸어 다니는 화면. 앞에 선 곳의 안내만 오른쪽 아래에 나온다. */
function SpotWalk({ trip, city, spot, sky, menu }: { trip: Trip; city: City; spot: Spot; sky: SkyPhase; menu: ReactNode }) {
  const { choose, depart, finish } = useTripStore.getState();
  const stage = useRef<WalkStageHandle>(null);
  const [near, setNear] = useState<StreetPlace | null>(null);
  const [closed, setClosed] = useState(false);
  // 새로고침으로 돌아왔다면 이미 읽은 안내이므로 접어 둔다.
  const [infoOpen, setInfoOpen] = useState(trip.pos === null);
  const street = useMemo(() => spotStreet(spot, city), [spot, city]);
  const doneIds = trip.log.at(-1)!.choiceIds;

  const isDone = (place: StreetPlace) => place.choiceId !== undefined && doneIds.includes(place.choiceId);

  const interact = (place: StreetPlace) => {
    // 닫아 둔 안내판은 그 자리를 다시 누르면 열린다.
    if (closed) return setClosed(false);
    if (place.exit) {
      ambience.sfx(place.exit.leg.mode === 'walk' ? 'coin' : 'print');
      depart(place.exit.choice?.id ?? null);
    } else if (place.kind === 'finish') {
      finish();
    } else {
      const choice = spot.choices.find((c) => c.id === place.choiceId)!;
      if (doneIds.includes(choice.id) || choiceCost(choice) > trip.wallet) return;
      choose(choice.id);
      stage.current?.cheer();
      ambience.sfx(choice.bonusStamp ? 'stamp' : choice.items.length ? 'print' : 'coin');
    }
  };

  return (
    <>
      <WalkStage
        ref={stage}
        street={street}
        city={city}
        sky={sky}
        seed={city.spots.indexOf(spot) + 1}
        doneIds={doneIds}
        label={`${spot.name} 거리`}
        onNear={(place) => {
          setNear(place);
          setClosed(false);
          if (place) setInfoOpen(false);
        }}
        onInteract={interact}
        // 볼일이 끝난 안내판은 다시 걷기 시작하면 길을 비켜 준다.
        onWalk={() => near && isDone(near) && setClosed(true)}
        onFirstMove={() => setInfoOpen(false)}
      />
      <Hud>
        <HudTop>
          <NamePlate title={spot.name} sub={spot.localName} tag={spot.area} city={city} open={infoOpen} onToggle={() => setInfoOpen(!infoOpen)}>
            <SpotInfo spot={spot} city={city} sky={sky} />
          </NamePlate>
          {menu}
        </HudTop>
        {/* 가로로 든 휴대폰에서는 위아래가 모자라므로 오른쪽에 세로로 길게 편다 */}
        <div aria-live="polite" className="mt-auto flex min-h-0 justify-end short:absolute short:top-3 short:right-5 short:bottom-[4.75rem] short:z-20 short:w-[27rem] short:items-end">
          {near && !closed && (
            <div className="pointer-events-auto relative flex max-h-full min-h-0 w-full max-w-[25rem] flex-col max-sm:max-w-none short:max-w-none short:flex-row-reverse short:gap-2">
              <button
                type="button"
                onClick={() => setClosed(true)}
                aria-label="안내판 닫기"
                className="mb-2 flex min-h-11 shrink-0 items-center gap-1.5 self-end rounded-xl bg-ink/90 px-3.5 font-bold text-white shadow-lg hover:bg-ink"
              >
                닫기
                <CloseIcon className="size-5" />
              </button>
              <div className="min-h-0 touch-pan-y overflow-y-auto overscroll-contain rounded-[18px] shadow-2xl [scrollbar-width:thin] max-sm:max-h-[42dvh] short:flex-1">
                <PlacePanel key={near.id} place={near} trip={trip} city={city} spot={spot} onGo={() => interact(near)} />
              </div>
            </div>
          )}
        </div>
        <nav aria-label="이 거리에 있는 곳" className="flex shrink-0 gap-2 overflow-x-auto [scrollbar-width:none] sm:flex-wrap short:mt-auto short:flex-nowrap">
          {street.places.map((place) => (
            <button
              key={place.id}
              type="button"
              aria-current={near?.id === place.id ? 'location' : undefined}
              // 이미 그 앞에 서 있으면 들어간다. 버튼에 초점이 남은 채 Enter를 눌러도 이어진다.
              onClick={() => (near?.id === place.id ? interact(place) : stage.current?.walkTo(place))}
              className="pointer-events-auto flex min-h-11 shrink-0 items-center gap-2 rounded-xl bg-ink/90 px-3.5 font-semibold whitespace-nowrap text-white shadow-lg hover:bg-ink aria-[current]:bg-signal aria-[current]:text-ink"
            >
              {place.exit && <ModeIcon mode={place.exit.leg.mode} className="size-5" />}
              {place.label}
              {doneIds.includes(place.id) && <span className="text-sm opacity-70">다녀옴</span>}
            </button>
          ))}
        </nav>
      </Hud>
    </>
  );
}

function SpotInfo({ spot, city, sky }: { spot: Spot; city: City; sky: SkyPhase }) {
  const now = useNow(15_000);
  const hour = getLocalTime(now, city.utcOffset).hour;
  // 하늘을 직접 바꿔 둔 경우에는 실제 영업시간 안내가 화면과 어긋나므로 숨긴다.
  const closed = !isOpenNow(spot.hours, hour) && getSkyPhase(hour) === sky;

  return (
    <div>
      {hasPhoto(spot.image) && <SpotVisual spot={spot} city={city} sky={sky} className="aspect-[16/9]" />}
      <div className="flex items-start gap-3 p-4 leading-relaxed sm:p-5">
        <div className="flex-1 space-y-3">
          <p className="font-semibold">{spot.mood[sky === 'dawn' ? 'day' : sky]}</p>
          <p>{spot.desc}</p>
          {closed && (
            <p className="rounded-lg bg-panel-2 px-4 py-3 text-sm">
              지금 현지는 영업시간({spot.hours![0]}시~{spot.hours![1]}시)이 아닙니다. 대리 여행자는 그냥 들어가도 됩니다.
            </p>
          )}
        </div>
        <div className="shrink-0 rounded-full bg-paper p-1.5">
          <StampMark stamp={spot.stamp} ink={city.ink} animate className="size-20 [animation-delay:300ms]" />
        </div>
      </div>
    </div>
  );
}

interface PlacePanelProps {
  place: StreetPlace;
  trip: Trip;
  city: City;
  spot: Spot;
  onGo: () => void;
}

function PlacePanel({ place, trip, city, spot, onGo }: PlacePanelProps) {
  if (place.kind === 'finish') {
    return (
      <section className="anim-rise rounded-[18px] bg-ink p-4 text-white sm:p-5">
        <h2 className="text-2xl font-extrabold">오늘의 마지막 정류장입니다</h2>
        <p className="mt-1 text-white/80">버스에 타면 지금까지의 영수증과 스탬프로 여행기를 만들어 드립니다.</p>
        <button type="button" onClick={onGo} className="btn btn-primary mt-4 w-full text-lg">
          여행 마치고 여행기 보기
          <EnterKey />
        </button>
      </section>
    );
  }
  if (place.exit) return <ExitPanel place={place} trip={trip} city={city} onGo={onGo} />;

  const choice = spot.choices.find((c) => c.id === place.choiceId)!;
  const done = trip.log.at(-1)!.choiceIds.includes(choice.id);
  return done ? <ResultPanel trip={trip} city={city} choice={choice} /> : <OfferPanel trip={trip} city={city} choice={choice} onGo={onGo} />;
}

function OfferPanel({ trip, city, choice, onGo }: { trip: Trip; city: City; choice: Choice; onGo: () => void }) {
  const cost = choiceCost(choice);
  const short = cost > trip.wallet;
  return (
    <section className="panel anim-rise p-4 sm:p-5">
      <div className="flex items-start justify-between gap-4">
        <h2 className="text-xl leading-snug font-extrabold">{choice.title}</h2>
        <span className="dial text-lg font-bold whitespace-nowrap">{cost > 0 ? money(cost, city.currency) : '무료'}</span>
      </div>
      <p className="mt-2 leading-relaxed">{choice.desc}</p>
      {short ? (
        <>
          <p className="mt-3">지갑에 남은 돈이 모자랍니다.</p>
          <button
            type="button"
            onClick={() => {
              useTripStore.getState().topUp();
              ambience.sfx('coin');
            }}
            className="btn btn-ghost mt-3 w-full"
          >
            비상금 봉투 열기 (+{money(city.topUp, city.currency)})
          </button>
        </>
      ) : (
        <button type="button" onClick={onGo} className="btn btn-primary mt-4 w-full text-lg">
          {cost > 0 ? '돈 내고 들어가기' : '여기서 잠깐 멈추기'}
          <EnterKey />
        </button>
      )}
    </section>
  );
}

function ResultPanel({ trip, city, choice }: { trip: Trip; city: City; choice: Choice }) {
  const arrivedAt = trip.log.at(-1)!.arrivedAt;
  const [receiptOpen, setReceiptOpen] = useState(false);
  const receipt =
    choice.items.length > 0 ? trip.docs.findLast((d) => d.kind === 'receipt' && d.at >= arrivedAt && d.items[0]?.name === choice.items[0].name) : undefined;
  return (
    <section className="space-y-3 pb-2">
      <div className="panel anim-rise p-4 sm:p-5">
        <h2 className="text-xl font-extrabold">{choice.title}</h2>
        <p className="mt-2 leading-relaxed">{choice.result}</p>
        {choice.bonusStamp && (
          <div className="mt-4 flex items-center gap-4 rounded-xl bg-paper p-3 text-paper-text">
            <StampMark stamp={choice.bonusStamp} ink={city.ink} bonus animate className="size-24 shrink-0" />
            <p>
              <span className="block text-sm text-paper-muted">특별 스탬프를 받았습니다</span>
              <span className="block text-lg font-bold">{choice.bonusStamp.label}</span>
            </p>
          </div>
        )}
      </div>
      {receipt && (
        <>
          {/* 작은 화면에서는 영수증이 거리를 가리지 않도록 접어 둔다 */}
          <button type="button" aria-expanded={receiptOpen} onClick={() => setReceiptOpen(!receiptOpen)} className="btn btn-ghost hidden w-full compact:flex">
            {receiptOpen ? '영수증 접기' : `영수증 보기 (${money(receipt.total, city.currency)})`}
          </button>
          <div className={`anim-print mx-auto w-full max-w-80 drop-shadow-lg ${receiptOpen ? '' : 'compact:hidden'}`}>
            <Receipt doc={receipt} city={city} />
          </div>
        </>
      )}
    </section>
  );
}

function ExitPanel({ place, trip, city, onGo }: { place: StreetPlace; trip: Trip; city: City; onGo: () => void }) {
  const { choice, leg } = place.exit!;
  const target = getSpot(city, leg.to);
  const fare = leg.fare + (choice ? choiceCost(choice) : 0);
  return (
    <section className="anim-rise rounded-[18px] bg-ink p-4 text-white sm:p-5">
      <p className="flex items-center gap-2 text-white/80">
        <ModeIcon mode={leg.mode} className="size-6 shrink-0 text-signal" />
        {leg.mode === 'walk' ? MODE_LABEL.walk : leg.line} {duration(leg.minutes)}
        {fare > 0 && `, ${money(fare, city.currency)}`}
      </p>
      <h2 className="mt-2 text-2xl leading-tight font-extrabold">
        {choice?.hiddenRoute ? (
          choice.title
        ) : (
          <>
            {leg.from} <span className="text-signal">→</span> {leg.toStop}
          </>
        )}
      </h2>
      <p className="mt-2 leading-relaxed text-white/80">{choice?.desc ?? leg.note}</p>
      {fare > trip.wallet && <p className="mt-2 text-sm text-white/80">차비가 모자라서 출발할 때 비상금 봉투를 엽니다.</p>}
      <button type="button" onClick={onGo} className="btn btn-primary mt-4 w-full text-lg">
        {target.hidden ? '골목으로 들어가기' : leg.mode === 'walk' ? `${target.name}까지 걸어가기` : `${target.name} 가는 ${MODE_LABEL[leg.mode]} 타기`}
        <ArrowIcon />
        <EnterKey />
      </button>
    </section>
  );
}

const EnterKey = () => <kbd className="rounded bg-ink px-1.5 py-0.5 text-xs text-white pointer-coarse:hidden">Enter</kbd>;
