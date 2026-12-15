# 대신여행

실제 지명과 실제 동선으로 떠나는 대리 여행 웹 앱입니다. 지도 SDK, 날씨 API, LLM, 백엔드 없이 정적 데이터와 브라우저 기능만으로 동작합니다. 거리, 랜드마크, 사람, 탈것은 모두 코드로 만든 3D 모델(three.js)이라 외부 모델이나 이미지 파일이 없습니다. 폰트도 번들에 포함되어 실행 중 외부 요청이 없습니다.

## 실행

Node 20.19 이상이 필요합니다.

```
npm install
npm run dev       # http://localhost:5230
```

| 명령 | 하는 일 |
| --- | --- |
| `npm run build` | 타입 검사 후 `dist/`에 정적 파일 생성 |
| `npm run preview` | 빌드 결과 확인 |
| `npm test` | 동선 데이터 검사와 완주 시뮬레이션 |

`dist/`는 어떤 정적 호스팅에도 그대로 올릴 수 있습니다. `main`에 push하면 GitHub Actions가 테스트와 빌드를 거쳐 GitHub Pages에 반영합니다.

다른 서비스 안에 넣을 때는 `VITE_HOME_URL=/돌아갈/주소`를 주고 빌드합니다. 왼쪽 위에 [홈으로] 단추가 생기고, 끝나지 않은 여행이 있으면 저장할지 묻고 그 주소로 돌아갑니다.

## 걸어 다니기

도시 안에서는 3D 거리에서 여행자를 직접 움직입니다.

| | 컴퓨터 | 휴대폰 |
| --- | --- | --- |
| 걷기 | W A S D 또는 화살표, Shift를 누르면 달리기 | 화면 왼쪽을 밀기 |
| 둘러보기 | 마우스로 끌기 | 화면 오른쪽을 끌기 |
| 자동으로 걸어가기 | 바닥, 가게, 아래쪽 장소 이름 누르기 | 같음 |
| 들어가기, 타기 | 장소 앞에서 Enter 또는 안내판 버튼 | 안내판 버튼 |

- 도보 구간은 실제 경유지를 지나 끝까지 걸으면 도착합니다. 탈것은 실제 역을 차례로 지납니다.

## 구조

```
src/
├─ data/
│  ├─ types.ts               도시·스팟·선택지·이동 구간의 형태
│  ├─ destinations.ts        출발지, 도시 목록, 조회 함수
│  └─ cities/                osaka.ts, tokyo.ts, bangkok.ts
├─ store/useTripStore.ts     상태 머신과 localStorage 저장
├─ utils/
│  ├─ timeAndSound.ts        현지 시각, 하늘 단계, 배경 소리 재생(Web Audio)
│  ├─ soundscapes.ts         장소별 배경 소리의 악보
│  ├─ street.ts              거리 평면도, 충돌, 길찾기(화면과 무관한 순수 계산)
│  ├─ travelogue.ts          여행 기록을 여행기로 정리
│  └─ format.ts, useNow.ts
├─ three/                    3D. 처음 필요할 때 따로 불러온다
│  ├─ engine.ts              렌더러, 매 프레임 그리기, 정지 화면 굽기
│  ├─ walk.ts                3인칭 걷기(입력, 카메라)
│  ├─ ride.ts, flight.ts     탈것과 비행
│  ├─ preview.ts             첫 화면과 여행기 표지의 풍경
│  ├─ streetWorld.ts         평면도를 입체 거리로 세우기
│  ├─ landmarks.ts           랜드마크 15종
│  └─ buildings.ts, people.ts, kit.ts
├─ components/               단계별 화면, 3D 무대(Stage3D·WalkStage)와 그 위의 안내판(Hud), 탑승권·영수증·스탬프, 보관함
└─ assets/spots/             장소 사진을 넣는 곳(비어 있어도 됨)
```

상태는 `IDLE → DEPARTURE → IN_FLIGHT → ARRIVED → EXPLORING → SUMMARY` 순서로만 바뀝니다. 비행과 이동의 진행률은 시작 시각을 기준으로 계산하므로 새로고침해도 이어집니다.

## 도시 추가

1. `src/data/cities/`에 `City` 형태의 파일을 만듭니다.
2. `src/data/destinations.ts`의 `CITIES`에 넣습니다.
3. `npm test`를 실행합니다. 끊긴 동선, 겹치는 스탬프, 도달할 수 없는 스팟이 있으면 실패합니다.

`next`가 없는 선택지는 거리의 가게나 쉼터가 되고, `next`가 있는 선택지와 스팟의 `next`는 나가는 길이 됩니다. 구간의 `via`에 경유지를 적으면 이동하면서 그 이름표를 지나갑니다.

골목 루트는 스팟에 `hidden: true`, 그곳으로 가는 선택지에 `hiddenRoute: true`와 `next`를 주면 됩니다.

## 장소 소리

장소마다 배경 소리가 다르고 밤에는 조금 바뀝니다. `src/utils/soundscapes.ts`의 `SPOTS`에 스팟 id로 적습니다. 새로 추가한 스팟처럼 전용 소리가 없으면 그 스팟의 `ambience` 소리가 나옵니다. 휴대폰 스피커는 낮은 소리를 거의 내지 못하므로 특징이 되는 소리는 300Hz 위에 둡니다.

## 사진 넣기

각 스팟의 `image` 값과 같은 경로에 파일을 넣습니다. 예를 들어 도톤보리는 `src/assets/spots/osaka/dotonbori.jpg`입니다. jpg, png, webp, avif를 쓸 수 있습니다. 사진이 없거나 열리지 않으면 시간대에 맞는 3D 풍경이 보입니다. 사진은 왼쪽 위 장소 안내를 펼치면 나오고, 여행기 표지에도 쓰입니다.

## 알아 둘 점

- WebGL 2를 쓸 수 없는 브라우저에서는 3D 대신 안내판의 버튼만으로 여행이 이어집니다.
- 거리의 길이와 랜드마크 크기는 걷기 좋게 줄인 것으로 실제 축척이 아닙니다.
- 가격, 소요 시간, 영업시간은 2026년 12월 기준 참고값이며 일부는 어림값입니다. 환율은 `krwPerUnit`에 고정되어 있습니다.
- 항공사와 편명은 가상입니다. 영수증에도 실제 결제가 아니라는 문구가 찍힙니다.
- 시차는 고정 UTC 오프셋으로 계산합니다. 서머타임이 있는 도시를 추가하려면 `getLocalTime`을 `Intl.DateTimeFormat` 기반으로 바꿔야 합니다.
- 기록은 브라우저의 `localStorage`(`daesin-trip`)에만 있습니다. 최근 여행 50개까지 남습니다.
