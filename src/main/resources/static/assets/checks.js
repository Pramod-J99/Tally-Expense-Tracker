(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const dialog = el('setupChecks');
  const buttons = [...dialog.querySelectorAll('section button')];
  let cancel = () => {};
  function begin(id, wait, timeout) {
    cancel();
    const output = el(id);
    buttons.forEach(b => b.disabled = true);
    const job = {active:true, release:() => {}, say:message => {
      if (job.active) output.textContent = message;
    }};
    const timer = setTimeout(() => job.finish(timeout), wait);
    job.finish = message => {
      if (!job.active) return;
      job.say(message);
      job.active = false;
      clearTimeout(timer);
      buttons.forEach(b => b.disabled = false);
      job.release();
    };
    cancel = () => job.finish('Test stopped.');
    return job;
  }

  el('checkOpen').onclick = () => dialog.showModal();
  dialog.onclose = () => cancel();
  window.addEventListener('pagehide', () => cancel());
  document.addEventListener('visibilitychange', () => { if (document.hidden) cancel(); });

  el('checkMic').onclick = async () => {
    const job = begin('micResult', 15000, 'No sound detected. Check the input device, mute switch and permission.');
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia || !Audio)
      return job.finish('Open Tally over HTTPS in a browser with microphone support.');
    job.say('Waiting for permission...');
    let stream, context, frame;
    const stop = () => stream?.getTracks().forEach(track => track.stop());
    job.release = () => {
      cancelAnimationFrame(frame);
      stop();
      context?.close().catch(() => {});
      el('micLevel').value = 0;
    };
    try {
      context = new Audio();
      await context.resume();
      if (!job.active) return;
      stream = await navigator.mediaDevices.getUserMedia({audio:true});
      if (!job.active) return stop();
      const analyser = context.createAnalyser();
      context.createMediaStreamSource(stream).connect(analyser);
      const samples = new Float32Array(analyser.fftSize);
      job.say('Speak now. Watch the input meter.');
      let audible = 0;
      function measure() {
        analyser.getFloatTimeDomainData(samples);
        let sum = 0;
        for (const n of samples) sum += n*n;
        const rms = Math.sqrt(sum / samples.length);
        el('micLevel').value = Math.min(1, rms * 10);
        if (rms > 0.005 && ++audible >= 12)
          return job.finish('Audio detected. Now test recognition.');
        frame = requestAnimationFrame(measure);
      }
      measure();
    } catch (e) {
      job.finish(e.name === 'NotAllowedError' ? 'Allow microphone access in site settings and try again.'
        : 'Could not open the microphone. Check the selected device and close other audio apps.');
    }
  };

  el('checkSpeech').onclick = () => {
    const job = begin('speechResult', 15000, 'Timed out. Check your connection and try again.');
    const Recognizer = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognizer) return job.finish('Speech recognition unavailable. Try Chrome or type your question.');
    try {
      const rec = new Recognizer();
      rec.lang = 'en-IN';
      rec.continuous = rec.interimResults = false;
      job.release = () => {
        rec.onresult = rec.onerror = rec.onend = rec.onstart = null;
        try { rec.abort(); } catch {}
      };
      rec.onstart = () => job.say('Listening. Say “monthly summary”.');
      rec.onresult = e => {
        const result = e.results[e.resultIndex];
        if (!result?.isFinal) return;
        job.finish(/^monthly\s+summary[.!?]?$/i.test(result[0].transcript.trim())
          ? 'Success. The browser recognized the test phrase.'
          : 'Heard a different phrase. Try saying “monthly summary” again.');
      };
      rec.onerror = e => job.finish(({
        'not-allowed':'Allow microphone access in site settings.',
        'audio-capture':'Check your microphone and input device.',
        'no-speech':'No speech detected. Move closer and retry.',
        network:'Speech service unavailable. Check your connection or type instead.'
      })[e.error] || 'Speech service unavailable. Try Chrome or type your question.');
      rec.onend = () => job.finish('No final transcript. Try again.');
      job.say('Starting recognition...');
      rec.start();
    } catch { job.finish('Recognition could not start. Close other voice sessions and try again.'); }
  };

  el('checkCloud').onclick = async () => {
    const job = begin('cloudResult', 12000, 'Timed out. Local answers are still available.');
    const controller = new AbortController();
    job.release = () => controller.abort();
    job.say('Checking OpenAI...');
    try {
      const {status} = await api('finance/assistant/check-ai','POST',{consent:true}, controller.signal);
      job.finish(({
        ready:'Success. OpenAI returned the expected summary tool.',
        disabled:'OpenAI is off. The site owner can configure TALLY_AI_KEY on Render. Local answers work without it.',
        denied:'Access denied. The site owner should check the API key and model permissions.',
        limited:'OpenAI rate or usage limit reached. Try later or check API billing.',
        busy:'Too many requests. Try again in one minute.',
        unexpected:'Unexpected reply. Local answers are still available.'
      })[status] || 'OpenAI unavailable. Local answers are still available.');
    } catch { job.finish('Could not reach Tally. Check your connection and sign-in.'); }
  };
})();
