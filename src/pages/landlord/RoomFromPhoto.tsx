import { Button } from '../../components/atoms/Button';
import { Text } from '../../components/atoms/Text';
import { CtaBar } from '../../components/molecules/BottomBar';
import { NavBar } from '../../components/molecules/NavBar';
import { ScreenLayout } from '../../components/templates/ScreenLayout';
import { imageOf } from '../../data/assets';
import { useAppStore } from '../../store/appStore';

/**
 * "도면 사진 활용하기" 경로의 마지막 확인 화면.
 * 촬영 화면(CameraPage)에서 찍은 사진을 그대로 쓴다 — 5단계 그리기를 다시 만들지 않는다.
 */
export default function RoomFromPhoto({ onDone }: { onDone: () => void }) {
  const photo = useAppStore((s) => s.capturedPhotos.draft);

  return (
    <ScreenLayout
      header={<NavBar title="방 구조 확인" />}
      footer={
        <CtaBar>
          <Button fullWidth onClick={onDone}>
            이 도면으로 등록하기
          </Button>
        </CtaBar>
      }
    >
      <div style={{ paddingTop: 16 }}>
        <img
          src={photo ?? imageOf.room3d}
          alt="등록할 도면"
          style={{ width: '100%', borderRadius: 16 }}
        />
      </div>
      <div style={{ marginTop: 16, textAlign: 'center' }}>
        <Text variant="B2_R" color="tertiary">
          이 도면이 맞으면 등록해 주세요. 다시 찍으려면 뒤로 가면 됩니다.
        </Text>
      </div>
    </ScreenLayout>
  );
}
