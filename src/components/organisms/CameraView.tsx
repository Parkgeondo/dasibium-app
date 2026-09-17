import { imageOf } from '../../data/assets';
import styles from './CameraView.module.css';

interface CameraViewProps {
  /** 찍은 사진(dataURL)을 받는다 */
  onCapture: (dataUrl: string) => void;
  /** 좌하단에 뜨는 직전 촬영 썸네일 */
  lastShot?: string | null;
}

/**
 * 촬영 화면. Figma `1332:2939`.
 * 지금은 실제 카메라 대신 정해진 사진을 미리 띄워두고, 셔터를 누르면 그 사진을
 * 그대로 "찍은 사진"으로 쓴다.
 */
export function CameraView({ onCapture, lastShot }: CameraViewProps) {
  return (
    <>
      <div className={styles.stage}>
        <img src={imageOf.cameraMock} alt="" />
      </div>

      <div className={styles.controls}>
        <div className={styles.shutterRow}>
          <span className={styles.side}>
            {lastShot && (
              <span className={styles.lastShot}>
                <img src={lastShot} alt="방금 찍은 사진" />
              </span>
            )}
          </span>

          <button
            type="button"
            className={styles.shutter}
            aria-label="촬영"
            onClick={() => onCapture(imageOf.cameraMock)}
          >
            <img src="/icons/shutter.svg" alt="" />
          </button>

          <span className={styles.side} />
        </div>

        <div>
          <div className={styles.modes}>
            <span className={styles.modeOn}>사진</span>
            <span className={styles.modeOff}>동영상</span>
          </div>
          <div className={styles.homeBar} aria-hidden="true" />
        </div>
      </div>
    </>
  );
}
