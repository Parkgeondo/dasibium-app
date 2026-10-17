import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';

/**
 * UT 결과 페이지의 화면 재생용 — 주소에 `?ut-sheet=시트 이름 · 탭` 이 붙어 있으면 그 시트를 열어 둔다.
 * 재생 화면은 주소만으로 다시 띄워서, 버튼을 눌러야 열리는 바텀시트·확인 창은 이렇게 열어 줘야 보인다.
 * 이름은 시트의 제목(Dialog.Title) 그대로다. 참가자가 쓰는 화면에는 이 값이 붙지 않는다.
 */
export function useReplaySheet(open: (name: string, tab: string | undefined) => void) {
  const [search] = useSearchParams();
  const value = search.get('ut-sheet');
  useEffect(() => {
    if (!value) return;
    const [name, tab] = value.split(' · ');
    open(name, tab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
}
