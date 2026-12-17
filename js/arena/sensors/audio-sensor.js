/**
 * Sensor de micrófono (Web Audio API) para Nota Sostenida (hold-vowel)
 * y dictado por voz (Web Speech API) para Velocidad de Vocabulario y Acertijo.
 */
window.ArenaAudioSensor = (() => {
  let audioCtx = null;
  let stream = null;
  let rafId = null;
  let running = false;
  let recognition = null;

  async function startVowelHold({ onLevel, onPhase, onDrop, onError }) {
    stopVowelHold();
    running = true;

    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      const Ctx = window.AudioContext || window.webkitAudioContext;
      audioCtx = new Ctx();
      const src = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 1024;
      src.connect(analyser);

      const buf = new Float32Array(analyser.fftSize);
      const calibEnd = Date.now() + 1200;
      let noiseSum = 0;
      let noiseSamples = 0;
      let threshold = 0.035;
      let startedVoice = false;
      let dropSince = null;
      let lastSend = 0;

      if (onPhase) onPhase('CALIBRATING');

      const loop = () => {
        if (!running) return;
        analyser.getFloatTimeDomainData(buf);
        let sumSq = 0;
        for (let i = 0; i < buf.length; i++) sumSq += buf[i] * buf[i];
        const rms = Math.sqrt(sumSq / buf.length);
        const pct = Math.min(100, Math.round(rms * 360));

        if (Date.now() < calibEnd) {
          noiseSum += rms;
          noiseSamples += 1;
          threshold = Math.max(0.025, (noiseSum / Math.max(1, noiseSamples)) * 2.2);
          if (onLevel) onLevel(pct, false);
        } else {
          if (!startedVoice) {
            if (onPhase) onPhase('WAIT_VOICE');
            if (rms > threshold) {
              startedVoice = true;
              dropSince = null;
              if (onPhase) onPhase('HOLDING');
            }
          } else {
            if (rms < threshold * 0.72) {
              if (!dropSince) dropSince = Date.now();
              if (Date.now() - dropSince >= 350) {
                if (onDrop) onDrop();
                stopVowelHold();
                return;
              }
            } else {
              dropSince = null;
            }
          }
          if (Date.now() - lastSend > 120) {
            lastSend = Date.now();
            if (onLevel) onLevel(pct, startedVoice);
          }
        }
        rafId = requestAnimationFrame(loop);
      };
      rafId = requestAnimationFrame(loop);
    } catch (err) {
      if (onError) onError(err.message || 'No se pudo acceder al micrófono.');
      stopVowelHold();
    }
  }

  function stopVowelHold() {
    running = false;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = null;
    if (stream) {
      stream.getTracks().forEach(t => t.stop());
      stream = null;
    }
    if (audioCtx) {
      try { audioCtx.close(); } catch (_) {}
      audioCtx = null;
    }
  }

  function startSpeech({ continuous = true, onText, onEnd }) {
    stopSpeech();
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return false;

    recognition = new SR();
    recognition.lang = 'es-ES';
    recognition.continuous = continuous;
    recognition.interimResults = true;

    recognition.onresult = (ev) => {
      let full = '';
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        full += ' ' + ev.results[i][0].transcript;
      }
      if (onText && full.trim()) onText(full.trim());
    };
    recognition.onend = () => {
      if (onEnd) onEnd();
    };
    try {
      recognition.start();
      return true;
    } catch (_) {
      return false;
    }
  }

  function stopSpeech() {
    if (recognition) {
      try { recognition.stop(); } catch (_) {}
      recognition = null;
    }
  }

  return { startVowelHold, stopVowelHold, startSpeech, stopSpeech };
})();
