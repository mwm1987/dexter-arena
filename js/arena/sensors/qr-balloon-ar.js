/**
 * Sensor de cámara trasera + lector QR + Globo AR flotante sobre la cabeza.
 * Usado en:
 *  - chick-balloon (escanea DEXTER:ROJO:N / DEXTER:VERDE:N, dibuja globo animado arriba del QR y habilita botón reventar)
 *  - time-bomb (escanea QR de otro jugador para pasarle la bomba)
 */
window.ArenaQrArSensor = (() => {
  let stream = null;
  let rafId = null;
  let running = false;
  let lastDetected = null; // { code, label, team, cx, topY, size, seenAt }

  function parseDexterQr(raw) {
    const text = String(raw || '').trim().toUpperCase();
    const m = /^DEXTER:(ROJO|VERDE):(\d+)$/.exec(text);
    if (!m) return null;
    return { code: text, team: m[1], num: m[2], label: `${m[1]} ${m[2]}` };
  }

  function drawBalloonOverlay(ctx, w, h, det, poppedQrs) {
    ctx.clearRect(0, 0, w, h);
    if (!det || Date.now() - det.seenAt > 1200) return;

    const isPopped = poppedQrs && poppedQrs.includes(det.code);
    const bob = Math.sin(Date.now() / 180) * 8;
    const radius = Math.max(42, Math.min(76, det.size * 0.65));
    const bx = Math.max(radius + 10, Math.min(w - radius - 10, det.cx));
    const by = Math.max(radius + 20, det.topY - radius - 18 + bob);

    // Hilo del globo bajando hacia el QR/cabeza
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(bx, by + radius);
    ctx.lineTo(det.cx, det.topY);
    ctx.stroke();

    if (isPopped) {
      // Globo ya reventado vacío
      ctx.font = 'bold 34px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('💨', bx, by + 10);
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 16px sans-serif';
      ctx.fillText(`${det.label} (VACÍO)`, bx, by + 38);
      return;
    }

    // Cuerpo del globo
    const grad = ctx.createRadialGradient(bx - radius * 0.3, by - radius * 0.3, 6, bx, by, radius);
    if (det.team === 'ROJO') {
      grad.addColorStop(0, '#fca5a5');
      grad.addColorStop(0.55, '#ef4444');
      grad.addColorStop(1, '#991b1b');
    } else {
      grad.addColorStop(0, '#6ee7b7');
      grad.addColorStop(0.55, '#10b981');
      grad.addColorStop(1, '#065f46');
    }

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(bx, by, radius * 0.9, radius * 1.05, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();

    // Etiqueta del QR sobre el globo
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 18px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('🎈 ' + det.label, bx, by + 6);
  }

  async function start({ videoEl, overlayCanvas, mode = 'balloon', getPoppedQrs, onDetect, onError }) {
    stop();
    running = true;
    lastDetected = null;

    const scanCanvas = document.createElement('canvas');
    const scanCtx = scanCanvas.getContext('2d', { willReadFrequently: true });
    const overlayCtx = overlayCanvas ? overlayCanvas.getContext('2d') : null;

    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 640 }, height: { ideal: 480 } },
        audio: false
      });
      videoEl.srcObject = stream;
      await videoEl.play();

      const loop = () => {
        if (!running) return;
        if (videoEl.readyState >= 2 && window.jsQR) {
          const vw = videoEl.videoWidth || 480;
          const vh = videoEl.videoHeight || 360;
          if (scanCanvas.width !== vw || scanCanvas.height !== vh) {
            scanCanvas.width = vw;
            scanCanvas.height = vh;
          }
          if (overlayCanvas && (overlayCanvas.width !== vw || overlayCanvas.height !== vh)) {
            overlayCanvas.width = vw;
            overlayCanvas.height = vh;
          }

          scanCtx.drawImage(videoEl, 0, 0, vw, vh);
          const imgData = scanCtx.getImageData(0, 0, vw, vh);
          const qr = window.jsQR(imgData.data, vw, vh, { inversionAttempts: 'dontInvert' });

          if (qr && qr.data) {
            const parsed = parseDexterQr(qr.data);
            if (parsed) {
              const loc = qr.location;
              const cx = (loc.topLeftCorner.x + loc.topRightCorner.x) / 2;
              const topY = Math.min(loc.topLeftCorner.y, loc.topRightCorner.y);
              const size = Math.hypot(loc.topRightCorner.x - loc.topLeftCorner.x, loc.topRightCorner.y - loc.topLeftCorner.y);
              lastDetected = { ...parsed, cx, topY, size, seenAt: Date.now() };
              if (onDetect) onDetect(lastDetected);
            }
          } else if (lastDetected && Date.now() - lastDetected.seenAt > 1200) {
            lastDetected = null;
            if (onDetect) onDetect(null);
          }

          if (mode === 'balloon' && overlayCtx && overlayCanvas) {
            drawBalloonOverlay(overlayCtx, overlayCanvas.width, overlayCanvas.height, lastDetected, getPoppedQrs ? getPoppedQrs() : []);
          }
        }
        rafId = requestAnimationFrame(loop);
      };
      rafId = requestAnimationFrame(loop);
    } catch (err) {
      if (onError) onError(err.message || 'No se pudo abrir la cámara trasera.');
      stop();
    }
  }

  function getCurrentTarget() {
    if (!lastDetected || Date.now() - lastDetected.seenAt > 1200) return null;
    return lastDetected;
  }

  function stop() {
    running = false;
    lastDetected = null;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = null;
    if (stream) {
      stream.getTracks().forEach(t => t.stop());
      stream = null;
    }
  }

  return { start, stop, getCurrentTarget };
})();
