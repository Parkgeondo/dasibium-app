import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../../components/atoms/Button';
import { Field, Input } from '../../components/atoms/Field';
import { CtaBar } from '../../components/molecules/BottomBar';
import { DashedAddCard } from '../../components/molecules/BuildingCard';
import { NavBar } from '../../components/molecules/NavBar';
import { RoomMap } from '../../components/organisms/RoomMap';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { usePhotoSrc } from '../../hooks/usePhotos';
import { useToast } from '../../hooks/useToast';
import { activeTenant, useAppStore } from '../../store/appStore';
import styles from './ItemAdd.module.css';

/**
 * Figma `989:2531` 03-1 상태 기록 - 항목 추가.
 * 임대인이 빠뜨린 항목을 임차인이 직접 올려 요청한다.
 */
export default function TenantItemAdd() {
  const navigate = useNavigate();
  const toast = useToast((s) => s.show);
  const pins = useAppStore((s) => activeTenant(s).pins);
  const items = useAppStore((s) => activeTenant(s).items);
  const photoSrc = usePhotoSrc();

  const [name, setName] = useState('');
  /* 아직 촬영 연결 전이라 더미로 항목 사진을 빌려 쓴다 */
  const [shots, setShots] = useState<string[]>([]);

  return (
    <ScreenLayout
      gutter={false}
      header={<NavBar title="상태 기록" />}
      footer={
        <CtaBar>
          <Button
            fullWidth
            disabled={!name.trim()}
            onClick={() => {
              toast('임대인에게 항목 추가를 요청했습니다');
              setTimeout(() => navigate(-1), 700);
            }}
          >
            저장하기
          </Button>
        </CtaBar>
      }
    >
      <div className={styles.screen}>
        <RoomMap
          pins={pins.map((p) => ({ no: p.no, x: p.x, y: p.y }))}
          expandable
        />

        <div className={styles.body}>
          <Field label="항목 이름">
            {(id) => (
              <Input
                id={id}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="예) 벽지(도배)"
              />
            )}
          </Field>

          <div className={styles.photoField}>
            <span className={styles.photoLabel}>사진</span>

            {shots.length > 0 && (
              <div className={styles.shots}>
                {shots.map((k, i) => (
                  <img key={`${k}-${i}`} src={photoSrc(k)} alt="" loading="lazy" />
                ))}
              </div>
            )}

            <DashedAddCard
              icon="add-image"
              label="이미지 추가하기"
              onClick={() =>
                setShots((prev) => {
                  const pool = items.flatMap((i) => i.photos.map((p) => p.ref));
                  return pool.length ? [...prev, pool[prev.length % pool.length]] : prev;
                })
              }
            />
          </div>
        </div>
      </div>
    </ScreenLayout>
  );
}
