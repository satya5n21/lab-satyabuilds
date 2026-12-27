export type CameraError = 'insecure' | 'denied' | 'missing';

export async function startCamera(video: HTMLVideoElement): Promise<CameraError | null> {
  if (!window.isSecureContext || !navigator.mediaDevices) return 'insecure';
  try {
    video.srcObject = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
    });
    await video.play();
    video.classList.add('on');
    return null;
  } catch (e) {
    return (e as DOMException).name === 'NotAllowedError' ? 'denied' : 'missing';
  }
}

/** Typical phone main cameras see about 66 degrees along the long side of the picture. */
const LONG_SIDE_FOV = 66;

/** Vertical field of view of the part of the video that is visible after object-fit: cover. */
export function visibleFov(video: HTMLVideoElement, width: number, height: number) {
  const vw = video.videoWidth, vh = video.videoHeight;
  if (!vw || !vh) return 60;
  const focal = Math.max(vw, vh) / 2 / Math.tan((LONG_SIDE_FOV * Math.PI) / 360);
  const scale = Math.max(width / vw, height / vh);
  return (2 * Math.atan(height / scale / 2 / focal) * 180) / Math.PI;
}
