import { AssetIcon } from '../atoms/AssetIcon';
import { Icon } from '../atoms/Icon';
import styles from './SearchBox.module.css';
import { Pressable } from '../atoms/Pressable';

/**
 * 목록 위 검색창 — 치는 대로 바로 아래 목록을 거른다 (따로 "검색" 버튼 없음).
 * 키보드의 검색/엔터는 키보드만 내린다.
 */
export function SearchBox({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) {
  return (
    <form
      role="search"
      className={styles.search}
      onSubmit={(e) => {
        e.preventDefault();
        (document.activeElement as HTMLElement | null)?.blur();
      }}
    >
      <AssetIcon name="search" size={24} />
      <input
        type="search"
        className={styles.input}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        enterKeyHint="search"
        autoComplete="off"
      />
      {value && (
        <Pressable
          feedback="icon"
          data-motion="fade"
          className={styles.clear}
          onClick={() => onChange('')}
          aria-label="검색어 지우기"
        >
          <Icon name="close" size={14} />
        </Pressable>
      )}
    </form>
  );
}
