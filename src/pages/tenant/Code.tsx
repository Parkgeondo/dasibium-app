import { useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Button } from '../../components/atoms/Button';
import { CtaBar } from '../../components/molecules/BottomBar';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { TENANT_ACCESS_CODE } from '../../data/mock';
import { useToast } from '../../hooks/useToast';
import { useAppStore } from '../../store/appStore';
import styles from './Code.module.css';
import { Pressable } from '../../components/atoms/Pressable';

const LENGTH = 6;

/** Figma `900:2716` 01 코드 입력 */
export default function TenantCode() {
  const navigate = useNavigate();
  const toast = useToast((s) => s.show);
  const tenantAuthorized = useAppStore((s) => s.tenantAuthorized);
  const setAuthorized = useAppStore((s) => s.setTenantAuthorized);

  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const t = setTimeout(() => inputRef.current?.focus(), 300);
    return () => clearTimeout(t);
  }, []);

  if (import.meta.env.VITE_APP_ROLE === 'tenant' && tenantAuthorized) {
    return <Navigate to="/tenant/home" replace />;
  }

  /* 버튼은 막지 않는다 — 덜 넣고 누르면 몇 자리를 채워야 하는지 알려 주고 입력칸으로 돌려보낸다 */
  const submit = () => {
    if (code.length < LENGTH) {
      setError(`코드 ${LENGTH}자리를 모두 입력해 주세요 (${code.length}/${LENGTH})`);
      inputRef.current?.focus();
      return;
    }
    if (code === TENANT_ACCESS_CODE) {
      setAuthorized(true);
      navigate('/tenant/home');
      return;
    }
    setError('코드가 맞지 않습니다. 다시 확인해 주세요.');
  };

  return (
    <ScreenLayout
      gutter={false}
      footer={
        <CtaBar>
          <Button fullWidth onClick={submit}>
            다음으로
          </Button>
        </CtaBar>
      }
    >
      <div className={styles.body}>
        <img className={styles.illust} src="/images/ui/code-illust.svg" alt="" />

        {/* 안내 문구와 입력칸은 한 덩어리다 — 원본은 둘 사이만 20 으로 좁게 붙인다 */}
        <div className={styles.codeArea}>
          <h2 className={styles.lead}>임대인이 보내준 코드를 입력해 주세요</h2>

          <div className={styles.field}>
            <div className={`${styles.boxes} ${error ? styles.invalid : ''}`}>
              {Array.from({ length: LENGTH }, (_, i) => (
                <b key={i} className={i === code.length ? styles.on : undefined}>
                  {code[i] ?? ''}
                </b>
              ))}
              <input
                ref={inputRef}
                type="text"
                inputMode="text"
                autoComplete="one-time-code"
                maxLength={LENGTH}
                aria-label="인증 코드"
                aria-invalid={!!error || undefined}
                aria-describedby={error ? 'code-error' : undefined}
                value={code}
                onChange={(e) => {
                  setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, LENGTH));
                  setError('');
                }}
              />
            </div>

            {/* 오류는 입력칸 바로 아래 — 무엇을 고칠지 칸 곁에서 보이게 */}
            {error && (
              <p id="code-error" className={styles.error} role="alert" data-motion="reveal">
                {error}
              </p>
            )}
            <p className={styles.resend}>
              코드를 못 받았나요?
              <Pressable feedback="dim" onClick={() => toast('테스트용 코드 ABC123을 입력해 주세요')}>
                다시 요청
              </Pressable>
            </p>
          </div>
        </div>
      </div>
    </ScreenLayout>
  );
}
