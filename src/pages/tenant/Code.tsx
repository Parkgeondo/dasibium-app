import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../../components/atoms/Button';
import { CtaBar } from '../../components/molecules/BottomBar';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { TENANT_ACCESS_CODE } from '../../data/mock';
import { useToast } from '../../hooks/useToast';
import { useAppStore } from '../../store/appStore';
import styles from './Code.module.css';

const LENGTH = 6;

/** Figma `900:2716` 01 코드 입력 */
export default function TenantCode() {
  const navigate = useNavigate();
  const toast = useToast((s) => s.show);
  const setAuthorized = useAppStore((s) => s.setTenantAuthorized);

  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const t = setTimeout(() => inputRef.current?.focus(), 300);
    return () => clearTimeout(t);
  }, []);

  const submit = () => {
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
          <Button fullWidth disabled={code.length < LENGTH} onClick={submit}>
            다음으로
          </Button>
        </CtaBar>
      }
    >
      <div className={styles.body}>
        <img className={styles.illust} src="/images/code-illust.svg" alt="" />

        {/* 안내 문구와 입력칸은 한 덩어리다 — 원본은 둘 사이만 20 으로 좁게 붙인다 */}
        <div className={styles.codeArea}>
          <h2 className={styles.lead}>임대인이 보내준 코드를 입력해 주세요</h2>

          <div className={styles.field}>
            <div className={styles.boxes}>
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
                value={code}
                onChange={(e) => {
                  setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, LENGTH));
                  setError('');
                }}
              />
            </div>

            <p className={styles.resend}>
              코드를 못 받았나요?
              <button type="button" onClick={() => toast('코드를 다시 보냈습니다')}>
                다시 요청
              </button>
            </p>
            {error && <p className={styles.error}>{error}</p>}
          </div>
        </div>
      </div>
    </ScreenLayout>
  );
}
