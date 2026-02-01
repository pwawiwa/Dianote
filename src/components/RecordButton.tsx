import { useState, useRef, useCallback, useEffect } from 'react';

type Props = {
  onComplete: (audioBase64: string) => void;
  onStart: () => void;
  onCancel: () => void;
  onError?: (message: string) => void;
  onLiveTranscript?: (text: string) => void;
};

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

const SpeechRecognitionAPI =
  typeof window !== 'undefined' &&
  (window.SpeechRecognition || (window as unknown as { webkitSpeechRecognition?: typeof SpeechRecognition }).webkitSpeechRecognition);

export function RecordButton({ onComplete, onStart, onCancel, onError, onLiveTranscript }: Props) {
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const recognitionRef = useRef<InstanceType<typeof SpeechRecognition> | null>(null);
  const liveTranscriptRef = useRef<string>('');
  const isRecordingRef = useRef(false);

  // Timer when recording
  useEffect(() => {
    if (!recording) return;
    setSeconds(0);
    intervalRef.current = setInterval(() => {
      setSeconds((s) => s + 1);
    }, 1000);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [recording]);

  // Waveform: connect stream to analyser and draw
  useEffect(() => {
    if (!recording || !streamRef.current || !canvasRef.current) return;

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const audioContext = new AudioContext();
    const analyser = audioContext.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.8;
    const source = audioContext.createMediaStreamSource(streamRef.current);
    source.connect(analyser);

    audioContextRef.current = audioContext;
    analyserRef.current = analyser;

    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);
    const barCount = 32;
    const barGap = 2;

    function draw() {
      rafRef.current = requestAnimationFrame(draw);
      analyser.getByteFrequencyData(dataArray);

      const w = canvas.width;
      const h = canvas.height;
      const barWidth = (w - (barCount - 1) * barGap) / barCount;

      ctx.fillStyle = 'rgba(26, 27, 30, 1)';
      ctx.fillRect(0, 0, w, h);

      for (let i = 0; i < barCount; i++) {
        const slice = Math.floor((bufferLength / barCount) * i);
        const value = dataArray[slice] ?? 0;
        const barHeight = Math.max(2, (value / 255) * h * 0.8);
        const x = i * (barWidth + barGap);
        const y = h - barHeight;

        const gradient = ctx.createLinearGradient(0, h, 0, 0);
        gradient.addColorStop(0, '#4dabf7');
        gradient.addColorStop(1, '#ff6b6b');
        ctx.fillStyle = gradient;
        ctx.fillRect(x, y, barWidth, barHeight);
      }
    }
    draw();

    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      audioContext.close();
      audioContextRef.current = null;
      analyserRef.current = null;
    };
  }, [recording]);

  const startRecording = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      liveTranscriptRef.current = '';
      onLiveTranscript?.('');

      const recorder = new MediaRecorder(stream);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        isRecordingRef.current = false;
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        if (recognitionRef.current) {
          try {
            recognitionRef.current.stop();
          } catch {
            // ignore
          }
          recognitionRef.current = null;
        }
        const blob = new Blob(chunksRef.current, { type: 'audio/webm' });
        const reader = new FileReader();
        reader.onloadend = () => {
          const base64 = (reader.result as string).split(',')[1];
          if (base64) onComplete(base64);
        };
        reader.readAsDataURL(blob);
      };
      mediaRecorderRef.current = recorder;
      recorder.start(500);
      setRecording(true);
      isRecordingRef.current = true;
      onStart();

      if (SpeechRecognitionAPI && onLiveTranscript) {
        const SpeechRecognitionCtor = window.SpeechRecognition || (window as unknown as { webkitSpeechRecognition: typeof SpeechRecognition }).webkitSpeechRecognition;
        const recognition = new SpeechRecognitionCtor();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = 'en-US';
        recognition.onresult = (event: SpeechRecognitionEvent) => {
          let interim = '';
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const transcript = event.results[i][0].transcript;
            if (event.results[i].isFinal) {
              liveTranscriptRef.current += transcript;
            } else {
              interim += transcript;
            }
          }
          onLiveTranscript(liveTranscriptRef.current + interim);
        };
        recognition.onend = () => {
          if (isRecordingRef.current && recognitionRef.current) {
            try {
              recognition.start();
            } catch {
              // ignore
            }
          }
        };
        recognition.start();
        recognitionRef.current = recognition;
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('Recording failed:', err);
      if (onError) {
        if (message.includes('Permission') || message.includes('denied') || message.includes('NotAllowed')) {
          onError('Microphone access denied. Allow mic access in System Settings → Privacy & Security → Microphone.');
        } else if (message.includes('NotFound') || message.includes('no device')) {
          onError('No microphone found. Connect a mic and try again.');
        } else {
          onError(`Recording failed: ${message}`);
        }
      }
      onCancel();
    }
  }, [onComplete, onStart, onCancel, onError, onLiveTranscript]);

  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && recording) {
      mediaRecorderRef.current.stop();
      mediaRecorderRef.current = null;
      setRecording(false);
    }
  }, [recording]);

  return (
    <section className="record-section">
      {!recording ? (
        <button
          type="button"
          className="btn-record"
          onClick={startRecording}
          aria-label="Start recording"
        >
          <span className="btn-record-dot" />
          Start journal
        </button>
      ) : (
        <div className="record-active">
          <div className="record-timer">{formatTime(seconds)}</div>
          <canvas
            ref={canvasRef}
            className="record-waveform"
            width={280}
            height={56}
            aria-hidden
          />
          <div className="record-actions">
            <span className="record-label">Recording</span>
            <button type="button" className="btn btn-danger" onClick={stopRecording}>
              Stop
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
