/**
 * Sensor de movimiento (DeviceMotionEvent) para:
 *  - statue (menor movimiento acumulado gana)
 *  - shaker (mayor energía de sacudida gana)
 */
window.ArenaMotionSensor = (() => {
  let active = false;
  let handler = null;
  let timer = null;

  async function requestPermissionIfNeeded() {
    if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') {
      try {
        const res = await DeviceMotionEvent.requestPermission();
        return res === 'granted';
      } catch (_) {
        return false;
      }
    }
    return true;
  }

  function start({ mode, onSample }) {
    stop();
    active = true;
    let accum = 0;

    handler = (ev) => {
      if (!active) return;
      const a = ev.acceleration || ev.accelerationIncludingGravity;
      if (!a) return;
      const gx = a.x || 0;
      const gy = a.y || 0;
      const gz = a.z || 0;
      let mag = Math.sqrt(gx * gx + gy * gy + gz * gz);
      // Si solo hay accelerationIncludingGravity, restar ~9.81
      if (!ev.acceleration) mag = Math.abs(mag - 9.81);

      if (mode === 'statue') {
        if (mag > 0.25) accum += mag * 0.2;
      } else if (mode === 'shaker') {
        if (mag > 3.0) accum += mag * 0.45;
      }
    };

    window.addEventListener('devicemotion', handler);
    timer = setInterval(() => {
      if (!active) return;
      if (accum > 0) {
        const val = accum;
        accum = 0;
        if (onSample) onSample(val);
      }
    }, 200);
  }

  function stop() {
    active = false;
    if (handler) {
      window.removeEventListener('devicemotion', handler);
      handler = null;
    }
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
  }

  return { requestPermissionIfNeeded, start, stop };
})();
