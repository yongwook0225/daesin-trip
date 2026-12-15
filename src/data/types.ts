/** 모든 여행 데이터의 형태. 실행 중 외부 요청 없이 이 정적 데이터만 읽는다. */

export type CurrencyCode = 'JPY' | 'THB';

export interface Currency {
  code: CurrencyCode;
  symbol: string;
  /** 1단위당 원화. 실시간 환율이 아니라 앱에 고정된 참고값이다. */
  krwPerUnit: number;
}

export type TransitMode = 'walk' | 'train' | 'metro' | 'bus' | 'taxi' | 'boat';

export type AmbienceId =
  | 'airport'
  | 'cabin'
  | 'train'
  | 'metro'
  | 'bus'
  | 'walk'
  | 'road'
  | 'boat'
  | 'market'
  | 'street'
  | 'cafe'
  | 'temple'
  | 'park'
  | 'night';

export type SceneId =
  | 'airport'
  | 'market'
  | 'canal'
  | 'alley'
  | 'shops'
  | 'tsutenkaku'
  | 'umedaSky'
  | 'kaminarimon'
  | 'crossing'
  | 'skyscrapers'
  | 'chedi'
  | 'prang'
  | 'chinatown'
  | 'park'
  | 'pixelTower';

export interface LineItem {
  name: string;
  price: number;
}

/** 스팟과 스팟 사이의 실제 이동 구간 */
export interface Leg {
  to: string;
  mode: TransitMode;
  /** 노선/수단 이름 */
  line: string;
  from: string;
  toStop: string;
  /** 실제 소요 시간(분) */
  minutes: number;
  fare: number;
  note: string;
  /** 지나가는 실제 역이나 길. 이동 화면에 순서대로 나타난다. */
  via?: string[];
}

export interface Stamp {
  id: string;
  label: string;
  /** 도장 한가운데 찍히는 1~2글자 */
  glyph: string;
}

export interface Choice {
  id: string;
  title: string;
  desc: string;
  /** 가맹점 이름. items가 비어 있으면 영수증을 만들지 않는다. */
  vendor?: string;
  items: LineItem[];
  /** 고른 뒤에 나오는 이야기 */
  result: string;
  /** 여행기에 남는 한 줄 */
  highlight: string;
  /** 스팟 기본 스탬프 외에 추가로 얻는 스탬프 */
  bonusStamp?: Stamp;
  /** 있으면 스팟의 기본 다음 구간 대신 이 구간으로 간다 */
  next?: Leg;
  /** 골목(히든) 루트로 이어지는 선택지 */
  hiddenRoute?: boolean;
}

export interface Spot {
  id: string;
  name: string;
  localName: string;
  roman: string;
  area: string;
  scene: SceneId;
  /** soundscapes.ts에 이 장소만의 소리가 없을 때 대신 쓰는 소리 */
  ambience: AmbienceId;
  /** src/assets/spots/ 아래의 사진 경로(확장자 제외). 파일이 없으면 SVG 풍경이 대신 보인다. */
  image: string;
  desc: string;
  mood: { day: string; dusk: string; night: string };
  /** 현지 영업시간 [여는 시, 닫는 시]. 없으면 24시간 열린 공간이다. */
  hours?: [number, number];
  stamp: Stamp;
  choices: Choice[];
  next: Leg | null;
  hidden?: boolean;
}

export interface Airport {
  code: string;
  name: string;
  city: string;
  lat: number;
  lng: number;
}

export interface FlightRoute {
  flightNo: string;
  minutes: number;
  gate: string;
}

export interface CabinService {
  id: string;
  title: string;
  line: string;
}

export interface City {
  id: string;
  name: string;
  localName: string;
  roman: string;
  country: string;
  countryLocal: string;
  /** UTC 오프셋(시간) */
  utcOffset: number;
  currency: Currency;
  airport: Airport;
  tagline: string;
  /** 도시 대표색(도장 잉크, 노선 색) */
  ink: string;
  coverScene: SceneId;
  /** 출발 공항 코드별 항공편. 없는 공항은 직항이 없는 것이다. */
  flights: Record<string, FlightRoute>;
  budgets: { id: string; label: string; amount: number }[];
  topUp: number;
  cabinServices: CabinService[];
  startSpotId: string;
  spots: Spot[];
}
