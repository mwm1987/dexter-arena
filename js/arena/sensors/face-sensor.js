/**
 * Sensor facial con MediaPipe FaceLandmarker (CDN) para:
 *  - no-blink (detecta primer parpadeo)
 *  - blink-marathon (cuenta parpadeos completos en 15s)
 *  - face-mimic (detecta sonrisa, sorpresa, cejas arriba, guiño sostenido 400ms)
 */
window.ArenaFaceSensor = (() => {
  let landmarker = null;
  let stream = null;
  let rafId = null;
  let running = false;

  async function ensureLandmarker() {
    if (landmarker) return landmarker;
    const vision = await import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs');
    const filesetResolver = await vision.FilesetResolver.forVisionTasks(
      'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm'
    );
    landmarker = await vision.FaceLandmarker.createFromOptions(filesetResolver, {
      baseOptions: {
        modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
        delegate: 'GPU'
      },
      outputFaceBlendshapes: true,
      runningMode: 'VIDEO',
      numFaces: 1
    });
    return landmarker;
  }

  function getScore(blendshapes, name) {
    const item = blendshapes.find(b => b.categoryName === name);
    return item ? item.score : 0;
  }

  async function start({ videoEl, mode, expressionId, onReady, onBlink, onBlinkCount, onFaceProgress, onFaceMatched, onError }) {
    stop();
    running = true;

    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 360 } },
        audio: false
      });
      videoEl.srcObject = stream;
      await videoEl.play();

      const lm = await ensureLandmarker();
      if (!running) return;
      if (onReady) onReady();

      let closedFrames = 0;
      let eyesWereClosed = false;
      let lastBlinkTime = 0;
      let blinkTotal = 0;
      let matchStart = null;
      let lastReport = 0;
      let startGraceUntil = Date.now() + 1200; // 1.2s de gracia inicial para acomodarse

      const loop = () => {
        if (!running) return;
        const now = performance.now();
        if (videoEl.readyState >= 2) {
          const res = lm.detectForVideo(videoEl, now);
          const shapes = res.faceBlendshapes?.[0]?.categories;
          if (shapes) {
            const blinkL = getScore(shapes, 'eyeBlinkLeft');
            const blinkR = getScore(shapes, 'eyeBlinkRight');
            const avgBlink = (blinkL + blinkR) / 2;

            if (mode === 'no-blink') {
              if (Date.now() > startGraceUntil) {
                if (avgBlink > 0.52) {
                  closedFrames += 1;
                  if (closedFrames >= 2) {
                    if (onBlink) onBlink();
                    stop();
                    return;
                  }
                } else {
                  closedFrames = 0;
                }
              }
            } else if (mode === 'blink-marathon') {
              if (avgBlink > 0.48) {
                eyesWereClosed = true;
              } else if (eyesWereClosed && avgBlink < 0.25) {
                eyesWereClosed = false;
                if (Date.now() - lastBlinkTime > 120) {
                  lastBlinkTime = Date.now();
                  blinkTotal += 1;
                  if (onBlinkCount) onBlinkCount(blinkTotal);
                }
              }
            } else if (mode === 'face-mimic') {
              let matchScore = 0;
              if (expressionId === 'smile') {
                matchScore = (getScore(shapes, 'mouthSmileLeft') + getScore(shapes, 'mouthSmileRight')) / 2;
              } else if (expressionId === 'surprise') {
                matchScore = getScore(shapes, 'jawOpen');
              } else if (expressionId === 'brows') {
                matchScore = getScore(shapes, 'browInnerUp');
              } else if (expressionId === 'wink') {
                matchScore = Math.abs(blinkL - blinkR);
              }

              const pct = Math.min(100, Math.round((matchScore / 0.58) * 100));
              if (Date.now() - lastReport > 180) {
                lastReport = Date.now();
                if (onFaceProgress) onFaceProgress(pct);
              }

              if (matchScore >= 0.55) {
                if (!matchStart) matchStart = Date.now();
                if (Date.now() - matchStart >= 400) {
                  if (onFaceMatched) onFaceMatched();
                  stop();
                  return;
                }
              } else {
                matchStart = null;
              }
            }
          }
        }
        rafId = requestAnimationFrame(loop);
      };
      rafId = requestAnimationFrame(loop);
    } catch (err) {
      if (onError) onError(err.message || 'No se pudo iniciar la cámara facial.');
      stop();
    }
  }

  function stop() {
    running = false;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = null;
    if (stream) {
      stream.getTracks().forEach(t => t.stop());
      stream = null;
    }
  }

  return { start, stop };
})();
