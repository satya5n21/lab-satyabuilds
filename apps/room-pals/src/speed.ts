import type { WebGLRenderer } from 'three';

/** Sends the phone's frame rate to the computer running `npm run phone`, every three seconds. Test tool only. */
export function speedReport(renderer: WebGLRenderer, video: HTMLVideoElement, state: () => Record<string, unknown>) {
  const gl = renderer.getContext();
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  const os = /iPhone|iPad/.test(navigator.userAgent) ? 'iOS' : (/Android [\d.]+/.exec(navigator.userAgent)?.[0] ?? 'computer');
  let last = 0, since = 0, frames = 0, work = 0, worst = 0, videoFrames = 0, videoLate = 0;

  // How old the camera picture is by the time it shows.
  if ('requestVideoFrameCallback' in video) {
    const seen = (_: number, m: VideoFrameCallbackMetadata) => {
      videoFrames++;
      if (m.captureTime) videoLate = m.expectedDisplayTime - m.captureTime;
      video.requestVideoFrameCallback(seen);
    };
    video.requestVideoFrameCallback(seen);
  }

  return (start: number) => {
    const now = performance.now();
    if (last && start - last < 1000) { frames++; since += start - last; worst = Math.max(worst, start - last); work += now - start; }
    last = start;
    if (since < 3000) return;
    const body = {
      fps: Math.round((frames / since) * 1000), worstMs: Math.round(worst), scriptMs: +(work / frames).toFixed(1), ...state(),
      canvas: `${renderer.domElement.width}x${renderer.domElement.height}`, camera: `${video.videoWidth}x${video.videoHeight}`,
      cameraFps: Math.round((videoFrames / since) * 1000), cameraLateMs: Math.round(videoLate), os, gpu,
    };
    since = frames = work = worst = videoFrames = 0;
    fetch('/__speed', { method: 'POST', body: JSON.stringify(body) }).catch(() => {});
  };
}
