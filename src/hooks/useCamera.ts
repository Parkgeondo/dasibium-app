import { useCallback, useEffect, useRef, useState } from 'react';

type CameraStatus = 'starting' | 'live' | 'denied' | 'unsupported';

/**
 * 기기 카메라. HTTPS(또는 localhost)에서만 열린다.
 * 권한이 막히면 denied 로 떨어지고, 화면은 파일 선택으로 대체한다.
 */
const cameraSupported = () =>
  typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia);

export function useCamera() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  /* 지원 여부는 렌더 전에 알 수 있으니 초기값으로 정한다 */
  const [status, setStatus] = useState<CameraStatus>(() =>
    cameraSupported() ? 'starting' : 'unsupported',
  );

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }, []);

  const start = useCallback(async () => {
    if (!cameraSupported()) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setStatus('live');
    } catch {
      setStatus('denied');
    }
  }, []);

  useEffect(() => {
    void start();
    return stop;
  }, [start, stop]);

  /** 현재 프레임을 JPEG dataURL 로 뽑는다 */
  const capture = useCallback((): string | null => {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return null;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0);
    return canvas.toDataURL('image/jpeg', 0.85);
  }, []);

  return { videoRef, status, capture, stop };
}

/** 파일 선택으로 받은 이미지를 dataURL 로 */
export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}
