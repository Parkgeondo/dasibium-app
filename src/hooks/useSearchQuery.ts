import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';

/**
 * 목록 검색어를 주소의 `?q=` 에도 남긴다.
 * 결과를 눌러 들어갔다가 뒤로 오면 검색어와 결과가 그대로 남아 있게 하려고.
 * 글자마다 방문 기록이 쌓이지 않게 replace 로 바꾼다.
 *
 * 입력칸 값은 주소가 아니라 이 훅의 state 가 쥔다 — 주소 갱신은 한 박자 늦게 반영돼서,
 * 주소를 그대로 value 로 물리면 빨리 칠 때 글자가 지워진다 (겪은 것).
 */
export function useSearchQuery(): [string, (q: string) => void] {
  const [params, setParams] = useSearchParams();
  const [query, setLocal] = useState(() => params.get('q') ?? '');
  const setQuery = (q: string) => {
    setLocal(q);
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (q) next.set('q', q);
        else next.delete('q');
        return next;
      },
      { replace: true },
    );
  };
  return [query, setQuery];
}
