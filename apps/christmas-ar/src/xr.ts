import * as THREE from 'three';

/** Real floor tracking through WebXR (Chrome on ARCore Android phones): you can walk around what you place. */
export class XRWorld {
  /** Where the middle of the screen meets a real surface, once one has been found. */
  readonly hit = new THREE.Vector3();
  hasHit = false;
  private m = new THREE.Matrix4();

  private constructor(readonly session: XRSession, private renderer: THREE.WebGLRenderer, private source: XRHitTestSource) {}

  static async supported() {
    try { return (await navigator.xr?.isSessionSupported('immersive-ar')) ?? false; } catch { return false; }
  }

  /**
   * Must be called straight from a tap. Resolves null if the phone can't do it after all, so the caller can fall back.
   * `light` leaves out the camera pictures (needed for photos), which cost slow phones time on every frame.
   */
  static async start(renderer: THREE.WebGLRenderer, root: HTMLElement, light: boolean): Promise<XRWorld | null> {
    let session: XRSession | null = null;
    try {
      session = await navigator.xr!.requestSession('immersive-ar', {
        requiredFeatures: ['hit-test', 'local-floor'],
        optionalFeatures: ['dom-overlay', ...(light ? [] : ['camera-access'])],
        domOverlay: { root },
      } as XRSessionInit);
      if (!session.domOverlayState) throw new Error('No DOM overlay, so there would be no buttons');
      renderer.xr.enabled = true;
      renderer.xr.setReferenceSpaceType('local-floor');
      renderer.xr.setFramebufferScaleFactor(light ? 0.5 : 0.6); // about as sharp as the other mode; full size is far too much for budget phones
      await renderer.xr.setSession(session);
      const viewer = await session.requestReferenceSpace('viewer');
      const source = await session.requestHitTestSource!({ space: viewer });
      return new XRWorld(session, renderer, source!);
    } catch (e) {
      console.warn('WebXR unavailable, using camera and gyroscope instead:', e);
      await session?.end().catch(() => {});
      renderer.xr.enabled = false;
      return null;
    }
  }

  update(frame: XRFrame) {
    this.hasHit = false;
    const space = this.renderer.xr.getReferenceSpace();
    if (!space) return;
    for (const r of frame.getHitTestResults(this.source)) {
      const pose = r.getPose(space);
      if (!pose) continue;
      this.m.fromArray(pose.transform.matrix);
      if (this.m.elements[5] < 0.8) continue; // a wall or a slope, not a floor or table
      this.hit.setFromMatrixPosition(this.m);
      this.hasHit = true;
      return;
    }
  }

  /** The camera picture for this frame, if the browser shares it with the page. */
  cameraView(frame: XRFrame) {
    const space = this.renderer.xr.getReferenceSpace();
    const view = space && frame.getViewerPose(space)?.views[0];
    const cam = (view as unknown as { camera?: { width: number; height: number } } | undefined)?.camera;
    const xr = this.renderer.xr as unknown as { getCameraTexture?: (c: unknown) => THREE.Texture | undefined };
    const texture = cam && xr.getCameraTexture?.(cam);
    return cam && texture ? { texture, width: cam.width, height: cam.height } : null;
  }

  end() { this.session.end().catch(() => {}); }
}
