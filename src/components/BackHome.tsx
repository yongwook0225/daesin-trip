import { useCallback, useEffect, useRef, useState } from 'react';
import { useTripStore } from '../store/useTripStore';
import { BackIcon } from './Icons';

/** 다른 서비스 안에 넣어 빌드할 때 돌아갈 주소(VITE_HOME_URL). 따로 띄우면 비어 있고 단추도 없다. */
export const HOME_URL = import.meta.env.VITE_HOME_URL as string | undefined;

/** 여행 중에만 쌓아 두는 기록 한 칸의 표시. 휴대폰의 뒤로 가기가 이 칸을 걷어 내며 먼저 물어보게 한다. */
const GUARD = { leaveGuard: true };
const guarded = () => window.history.state?.leaveGuard === true;

/** 왼쪽 위의 돌아가기 단추. 끝나지 않은 여행이 있으면 저장할지 먼저 묻는다. */
export function BackHome() {
  return HOME_URL ? <BackHomeButton url={HOME_URL} /> : null;
}

function BackHomeButton({ url }: { url: string }) {
  const unfinished = useTripStore((s) => s.trip !== null && s.trip.phase !== 'SUMMARY');
  const [asking, setAsking] = useState(false);
  const leaving = useRef(false);

  const leave = useCallback(() => {
    leaving.current = true;
    // 쌓아 둔 칸을 걷어 내고 나가야 홈에서 뒤로 갔을 때 여기로 되돌아오지 않는다.
    if (guarded()) window.history.back();
    else window.location.replace(url);
  }, [url]);

  useEffect(() => {
    if (unfinished && !guarded()) window.history.pushState(GUARD, '');
  }, [unfinished]);

  useEffect(() => {
    const onPop = () => {
      if (guarded()) return;
      const { trip } = useTripStore.getState();
      if (leaving.current || !trip || trip.phase === 'SUMMARY') window.location.replace(url);
      else setAsking(true);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [url]);

  const stay = () => {
    setAsking(false);
    if (!guarded()) window.history.pushState(GUARD, '');
  };

  return (
    <>
      <button
        type="button"
        onClick={() => (unfinished ? setAsking(true) : leave())}
        aria-label="홈으로 돌아가기"
        className="-ml-2 flex h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-lg px-2 font-semibold hover:bg-white/10"
      >
        <BackIcon className="size-6" />
        <span className="max-sm:hidden">홈으로</span>
      </button>
      {asking && (
        <LeaveDialog
          onStay={stay}
          onSave={leave}
          onDiscard={() => {
            // 끝낸 여행의 여권·영수증은 남고, 지금 여행만 지운다.
            leaving.current = true;
            useTripStore.getState().reset();
            leave();
          }}
        />
      )}
    </>
  );
}

function LeaveDialog({ onStay, onSave, onDiscard }: { onStay: () => void; onSave: () => void; onDiscard: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    if (!dialog.open) dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby="leave-title"
      onCancel={(e) => {
        e.preventDefault();
        onStay();
      }}
      // 뒤의 3D 거리가 같은 자판을 듣고 움직이지 않게 막는다.
      onKeyDown={(e) => e.stopPropagation()}
      onClick={(e) => e.target === e.currentTarget && onStay()}
      className="m-auto w-[min(92vw,24rem)] rounded-2xl bg-panel p-0 text-fg"
    >
      <div className="p-5 sm:p-6">
        <h2 id="leave-title" className="text-xl font-extrabold">
          진행 상황을 저장할까요?
        </h2>
        <p className="mt-2 text-muted">저장하면 이 기기에서 이어서 여행할 수 있습니다.</p>
        <div className="mt-5 grid gap-2">
          <button type="button" autoFocus onClick={onSave} className="btn btn-primary w-full">
            저장하고 나가기
          </button>
          <button type="button" onClick={onDiscard} className="btn btn-ghost w-full">
            저장하지 않고 나가기
          </button>
          <button type="button" onClick={onStay} className="min-h-11 font-semibold underline underline-offset-4">
            계속 여행하기
          </button>
        </div>
      </div>
    </dialog>
  );
}
