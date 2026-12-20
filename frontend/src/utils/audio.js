// Web Audio API payment sounds synthesizer (Zero external dependencies)

export const playPaymentSuccessSound = () => {
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    const ctx = new AudioContext();

    const now = ctx.currentTime;
    
    // Play an uplifting harmonic chord progression (C5 -> E5 -> G5 -> C6)
    const notes = [523.25, 659.25, 783.99, 1046.50];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.08);

      gain.gain.setValueAtTime(0, now + idx * 0.08);
      gain.gain.linearRampToValueAtTime(0.18, now + idx * 0.08 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.4);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.45);
    });
  } catch (e) {
    console.warn('Audio play suppressed:', e);
  }
};

export const playCashbackChime = () => {
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    const ctx = new AudioContext();
    const now = ctx.currentTime;

    [783.99, 987.77, 1174.66, 1567.98].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.06);

      gain.gain.setValueAtTime(0.15, now + idx * 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.06 + 0.35);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + idx * 0.06);
      osc.stop(now + idx * 0.06 + 0.4);
    });
  } catch (e) {
    console.warn('Cashback audio suppressed:', e);
  }
};

export const playCashbackSound = playCashbackChime;

export const playClickSound = () => {
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(800, ctx.currentTime);
    gain.gain.setValueAtTime(0.04, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.05);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.06);
  } catch (e) {}
};

export const playDebitSound = () => {
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    const ctx = new AudioContext();
    const now = ctx.currentTime;

    [659.25, 523.25].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.09);

      gain.gain.setValueAtTime(0, now + idx * 0.09);
      gain.gain.linearRampToValueAtTime(0.16, now + idx * 0.09 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.09 + 0.28);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.09);
      osc.stop(now + idx * 0.09 + 0.32);
    });
  } catch (e) {
    console.warn('Debit audio suppressed:', e);
  }
};

const SOUNDBOX_STORAGE_KEY = 'apnapay_soundbox';

export const isVoiceSoundboxEnabled = () => {
  if (typeof window === 'undefined') return true;
  return localStorage.getItem(SOUNDBOX_STORAGE_KEY) !== 'false';
};

export const setVoiceSoundboxEnabled = (enabled) => {
  if (typeof window === 'undefined') return;
  localStorage.setItem(SOUNDBOX_STORAGE_KEY, String(Boolean(enabled)));
};

function formatSpokenAmount(amount) {
  const num = Number(amount);
  if (!Number.isFinite(num) || num <= 0) return '0';
  return Number.isInteger(num) ? String(num) : num.toFixed(2).replace(/\.00$/, '');
}

/**
 * Plays a distinct Credit/Debit chime and speaks the transaction amount via Web Speech API (Soundbox).
 */
export const announceTransactionAudio = ({
  type = 'CREDIT',
  amount = 0,
  force = false,
  language = null,
} = {}) => {
  try {
    if (!force && !isVoiceSoundboxEnabled()) return;

    const normalizedType = String(type).toUpperCase() === 'DEBIT' ? 'DEBIT' : 'CREDIT';
    if (normalizedType === 'DEBIT') {
      playDebitSound();
    } else {
      playPaymentSuccessSound();
    }

    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;

    const amtText = formatSpokenAmount(amount);
    const activeLang =
      language || localStorage.getItem('apnapay_lang') || 'hinglish';
    const isHinglishOrHindi = activeLang === 'hinglish' || activeLang === 'hi';

    const message = isHinglishOrHindi
      ? normalizedType === 'DEBIT'
        ? `ApnyPay wallet se ${amtText} rupaye debit hue hain.`
        : `ApnyPay wallet mein ${amtText} rupaye credit hue hain.`
      : normalizedType === 'DEBIT'
      ? `${amtText} rupees debited from your ApnyPay wallet.`
      : `${amtText} rupees credited to your ApnyPay wallet.`;

    const speakNow = () => {
      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(message);
        const voices = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
        const preferredVoice =
          voices.find((v) => /en[-_]IN/i.test(v.lang)) ||
          voices.find((v) => /hi[-_]IN/i.test(v.lang)) ||
          voices.find((v) => /^en/i.test(v.lang));
        if (preferredVoice) {
          utterance.voice = preferredVoice;
          utterance.lang = preferredVoice.lang;
        } else {
          utterance.lang = 'en-IN';
        }
        utterance.rate = 0.98;
        utterance.pitch = 1.04;
        utterance.volume = 1;
        window.speechSynthesis.speak(utterance);
      } catch (err) {
        console.warn('Speech synthesis suppressed:', err);
      }
    };

    // Short delay so the payment chime lands cleanly right before voice announcement
    setTimeout(speakNow, 180);
  } catch (e) {
    console.warn('Soundbox announcement suppressed:', e);
  }
};
