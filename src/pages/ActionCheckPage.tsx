import React, { useEffect, useRef, useState } from 'react';
import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';
import {
  Camera,
  CheckCircle2,
  FlipHorizontal,
  Grid3X3,
  Info,
  Pause,
  Play,
  Shield,
  SkipBack,
  SkipForward,
  Square,
  Timer,
  Upload,
  Video,
  Zap,
} from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import { t } from '@/i18n/translations';
import { computePoseMetrics2D, type Point2D, type PoseMetrics2D } from '@/lib/pose-geometry';
import { toIsoDate } from '@/lib/utils';
import { Button, Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Primitives';

const POSE_CONNECTIONS: Array<[number, number]> = [
  [11, 12],
  [11, 13],
  [13, 15],
  [12, 14],
  [14, 16],
  [11, 23],
  [12, 24],
  [23, 24],
  [23, 25],
  [25, 27],
  [24, 26],
  [26, 28],
];

export const ActionCheckPage: React.FC = () => {
  const { language, currentUser, authorizedPassports, actionAnalyses, saveActionAnalysis } =
    useAppData();

  const [playerId, setPlayerId] = useState(authorizedPassports[0]?.id ?? '');
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [modelStatus, setModelStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [metrics, setMetrics] = useState<PoseMetrics2D | null>(null);
  const [bfcMs, setBfcMs] = useState<number | undefined>(undefined);
  const [ffcMs, setFfcMs] = useState<number | undefined>(undefined);
  const [releaseMs, setReleaseMs] = useState<number | undefined>(undefined);
  const [phaseSource, setPhaseSource] = useState<'estimated' | 'coach_confirmed'>('estimated');
  const [observations, setObservations] = useState('');
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  // In-app camera & pro recording controls
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [targetFps, setTargetFps] = useState<30 | 60>(60);
  const [countdownSec, setCountdownSec] = useState<0 | 3 | 5>(0);
  const [activeCountdown, setActiveCountdown] = useState<number | null>(null);
  const [showGrid, setShowGrid] = useState(true);
  const [torchOn, setTorchOn] = useState(false);
  const [torchSupported, setTorchSupported] = useState(false);
  const [zoomSupported, setZoomSupported] = useState(false);
  const [zoomRange, setZoomRange] = useState<{ min: number; max: number; step: number }>({
    min: 1,
    max: 3,
    step: 0.1,
  });
  const [zoomValue, setZoomValue] = useState(1);
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);

  // Slow-mo playback controls
  const [playbackRate, setPlaybackRate] = useState<0.25 | 0.5 | 1>(0.5);
  const [isPlaying, setIsPlaying] = useState(false);

  const liveVideoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const landmarkerRef = useRef<PoseLandmarker | null>(null);
  const rafRef = useRef<number | null>(null);

  const selectedId = playerId || authorizedPassports[0]?.id || '';

  useEffect(() => {
    let active = true;
    async function initPose() {
      setModelStatus('loading');
      try {
        const vision = await FilesetResolver.forVisionTasks(
          'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm'
        );
        const landmarker = await PoseLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath:
              'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task',
            delegate: 'GPU',
          },
          runningMode: 'VIDEO',
          numPoses: 1,
        });
        if (active) {
          landmarkerRef.current = landmarker;
          setModelStatus('ready');
        }
      } catch {
        if (active) setModelStatus('error');
      }
    }
    void initPose();
    return () => {
      active = false;
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (recordTimerRef.current) clearInterval(recordTimerRef.current);
      if (streamRef.current) streamRef.current.getTracks().forEach((tr) => tr.stop());
      if (videoUrl) URL.revokeObjectURL(videoUrl);
    };
  }, []);

  const stopCameraStream = () => {
    if (recordTimerRef.current) {
      clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
    setIsRecording(false);
    setTorchOn(false);
  };

  const startCamera = async (mode: 'environment' | 'user' = facingMode, fps: 30 | 60 = targetFps) => {
    setCameraError(null);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((tr) => tr.stop());
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: mode },
          frameRate: { ideal: fps },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);

      const track = stream.getVideoTracks()[0];
      const caps = track?.getCapabilities?.() as
        | (MediaTrackCapabilities & {
            torch?: boolean;
            zoom?: { min: number; max: number; step: number };
          })
        | undefined;
      setTorchSupported(Boolean(caps?.torch));
      if (caps?.zoom) {
        setZoomSupported(true);
        setZoomRange({
          min: caps.zoom.min ?? 1,
          max: caps.zoom.max ?? 3,
          step: caps.zoom.step ?? 0.1,
        });
        setZoomValue(caps.zoom.min ?? 1);
      } else {
        setZoomSupported(false);
        setZoomValue(1);
      }

      setTimeout(() => {
        if (liveVideoRef.current) {
          liveVideoRef.current.srcObject = stream;
        }
      }, 50);
    } catch (err) {
      setCameraError(
        err instanceof Error
          ? `Camera access unavailable: ${err.message}`
          : 'Camera permission denied or unavailable on this device.'
      );
    }
  };

  const handleFlipCamera = () => {
    const next = facingMode === 'environment' ? 'user' : 'environment';
    setFacingMode(next);
    if (cameraOpen) void startCamera(next, targetFps);
  };

  const handleFpsChange = (fps: 30 | 60) => {
    setTargetFps(fps);
    if (cameraOpen && !isRecording) void startCamera(facingMode, fps);
  };

  const handleZoomChange = async (val: number) => {
    setZoomValue(val);
    const track = streamRef.current?.getVideoTracks()[0];
    if (track && zoomSupported) {
      try {
        await track.applyConstraints({
          advanced: [{ zoom: val } as MediaTrackConstraintSet],
        });
      } catch {
        // Fallback to CSS scale preview if hardware zoom constraint fails
      }
    }
  };

  const handleTorchToggle = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || !torchSupported) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      // Ignore unsupported torch state
    }
  };

  const beginRecording = () => {
    if (!streamRef.current) return;
    chunksRef.current = [];
    const recorder = new MediaRecorder(streamRef.current);
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunksRef.current.push(e.data);
    };
    recorder.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'video/webm' });
      if (videoUrl) URL.revokeObjectURL(videoUrl);
      setVideoUrl(URL.createObjectURL(blob));
      setBfcMs(undefined);
      setFfcMs(undefined);
      setReleaseMs(undefined);
      setSavedMsg(null);
      stopCameraStream();
    };
    recorderRef.current = recorder;
    recorder.start();
    setIsRecording(true);
    setRecordSeconds(0);
    recordTimerRef.current = window.setInterval(() => {
      setRecordSeconds((s) => s + 1);
    }, 1000);
  };

  const handleRecordClick = () => {
    if (isRecording) {
      recorderRef.current?.stop();
      if (recordTimerRef.current) {
        clearInterval(recordTimerRef.current);
        recordTimerRef.current = null;
      }
      setIsRecording(false);
      return;
    }

    if (countdownSec === 0) {
      beginRecording();
      return;
    }

    setActiveCountdown(countdownSec);
    let remaining = countdownSec;
    const timer = window.setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        clearInterval(timer);
        setActiveCountdown(null);
        beginRecording();
      } else {
        setActiveCountdown(remaining);
      }
    }, 1000);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    stopCameraStream();
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    setVideoUrl(URL.createObjectURL(file));
    setBfcMs(undefined);
    setFfcMs(undefined);
    setReleaseMs(undefined);
    setSavedMsg(null);
  };

  const drawFrame = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    const landmarker = landmarkerRef.current;
    if (!video || !canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (video.videoWidth > 0 && video.videoHeight > 0) {
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      if (landmarker) {
        const result = landmarker.detectForVideo(video, performance.now());
        const pose = result.landmarks?.[0] as Point2D[] | undefined;
        if (pose && pose.length >= 29) {
          ctx.strokeStyle = '#16A34A';
          ctx.lineWidth = 3;
          for (const [a, b] of POSE_CONNECTIONS) {
            const pa = pose[a];
            const pb = pose[b];
            ctx.beginPath();
            ctx.moveTo(pa.x * canvas.width, pa.y * canvas.height);
            ctx.lineTo(pb.x * canvas.width, pb.y * canvas.height);
            ctx.stroke();
          }

          ctx.strokeStyle = '#FF9500';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(pose[11].x * canvas.width, pose[11].y * canvas.height);
          ctx.lineTo(pose[12].x * canvas.width, pose[12].y * canvas.height);
          ctx.moveTo(pose[23].x * canvas.width, pose[23].y * canvas.height);
          ctx.lineTo(pose[24].x * canvas.width, pose[24].y * canvas.height);
          ctx.stroke();

          const computed = computePoseMetrics2D(pose);
          if (computed) {
            setMetrics(computed);
            if (pose[16].y < pose[12].y && releaseMs === undefined) {
              setReleaseMs(Math.round(video.currentTime * 1000));
            }
          }
        }
      }
    }

    if (!video.paused && !video.ended) {
      rafRef.current = requestAnimationFrame(drawFrame);
    } else {
      setIsPlaying(false);
    }
  };

  const togglePlayPause = () => {
    const v = videoRef.current;
    if (!v) return;
    v.playbackRate = playbackRate;
    if (v.paused) {
      void v.play();
      setIsPlaying(true);
      rafRef.current = requestAnimationFrame(drawFrame);
    } else {
      v.pause();
      setIsPlaying(false);
    }
  };

  const stepFrame = (deltaSec: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.pause();
    setIsPlaying(false);
    v.currentTime = Math.max(0, Math.min(v.duration || 0, v.currentTime + deltaSec));
    setTimeout(drawFrame, 30);
  };

  const changePlaybackRate = (rate: 0.25 | 0.5 | 1) => {
    setPlaybackRate(rate);
    if (videoRef.current) videoRef.current.playbackRate = rate;
  };

  const markPhase = (phase: 'bfc' | 'ffc' | 'release') => {
    const ms = Math.round((videoRef.current?.currentTime ?? 0) * 1000);
    if (phase === 'bfc') setBfcMs(ms);
    if (phase === 'ffc') setFfcMs(ms);
    if (phase === 'release') setReleaseMs(ms);
    setPhaseSource('coach_confirmed');
  };

  const handleSaveAnalysis = () => {
    if (!selectedId) return;
    void saveActionAnalysis({
      playerId: selectedId,
      coachProfileId: currentUser?.id,
      recordedDate: toIsoDate(),
      fps: targetFps,
      backFootContactMs: bfcMs,
      frontFootContactMs: ffcMs,
      ballReleaseMs: releaseMs,
      phaseDetectionSource: phaseSource,
      shoulderAlignmentDeg: metrics?.shoulderAlignmentDeg,
      hipAlignmentDeg: metrics?.hipAlignmentDeg,
      frontKneeAngleDeg: metrics?.frontKneeAngleDeg,
      trunkLeanDeg: metrics?.trunkLeanDeg,
      observations:
        observations ||
        '2D side-on pose check reviewed locally. Use as coaching feedback alongside workload monitoring.',
      coachConfirmed: phaseSource === 'coach_confirmed',
      videoSharedExplicitly: false,
    });
    setSavedMsg('Analysis metadata saved. Video remained strictly on-device.');
  };

  const playerHistory = actionAnalyses.filter((a) => a.playerId === selectedId);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1D1D1F]">
            {t(language, 'navActionCheck')}
          </h1>
          <p className="text-sm text-[#6E6E73]">
            On-device 2D coaching review (not a medical diagnosis).
          </p>
        </div>

        {authorizedPassports.length > 1 && (
          <select
            value={selectedId}
            onChange={(e) => setPlayerId(e.target.value)}
            className="rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm font-medium"
          >
            {authorizedPassports.map((p) => (
              <option key={p.id} value={p.id}>
                {p.fullName}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Privacy Notice */}
      <div className="rounded-2xl border border-[#16A34A]/20 bg-[#16A34A]/[0.06] px-4 py-3 text-xs font-medium text-[#15803D] flex items-center gap-2">
        <Shield className="h-4 w-4 shrink-0" />
        <span>On-device only — video never leaves your phone.</span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <Camera className="h-5 w-5 text-[#16A34A]" />
              Pro Action Camera &amp; Review
            </CardTitle>
            <span className="text-xs text-[#6E6E73]">
              Pose: {modelStatus === 'ready' ? 'Ready' : modelStatus === 'loading' ? 'Loading...' : 'Fallback'}
            </span>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Source Launcher */}
            {!cameraOpen && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Button
                  type="button"
                  size="lg"
                  onClick={() => void startCamera(facingMode, targetFps)}
                >
                  <Video className="h-5 w-5" />
                  Open Pro Camera
                </Button>
                <label className="flex items-center justify-center gap-2 rounded-xl border border-black/10 bg-[#F5F5F7] px-4 py-3 text-sm font-semibold text-[#1D1D1F] cursor-pointer hover:bg-black/[0.06]">
                  <Upload className="h-4 w-4 text-[#16A34A]" />
                  <span>Upload Video Clip</span>
                  <input
                    type="file"
                    accept="video/*"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </label>
              </div>
            )}

            {cameraError && (
              <div className="rounded-xl border border-[#FF3B30]/30 bg-[#FF3B30]/10 p-3 text-xs text-[#C92117]">
                {cameraError}
              </div>
            )}

            {/* Live In-App Pro Camera Viewfinder */}
            {cameraOpen && (
              <div className="space-y-3">
                <div className="relative rounded-2xl overflow-hidden bg-black aspect-[9/16] sm:aspect-video max-h-[460px] mx-auto">
                  <video
                    ref={liveVideoRef}
                    autoPlay
                    muted
                    playsInline
                    style={!zoomSupported ? { transform: `scale(${zoomValue})` } : undefined}
                    className="w-full h-full object-cover"
                  />

                  {/* Side-on Alignment Grid & Plumb Line */}
                  {showGrid && (
                    <div className="pointer-events-none absolute inset-0">
                      <div className="absolute inset-y-0 left-1/2 w-px bg-white/40" />
                      <div className="absolute inset-x-0 top-1/3 h-px bg-white/25" />
                      <div className="absolute inset-x-0 top-2/3 h-px bg-white/25" />
                      <div className="absolute bottom-3 left-3 rounded-full bg-black/50 px-2.5 py-1 text-[10px] font-semibold text-white">
                        Align side-on crease
                      </div>
                    </div>
                  )}

                  {/* Recording Timer Pill */}
                  {isRecording && (
                    <div className="absolute top-3 left-3 flex items-center gap-1.5 rounded-full bg-[#FF3B30] px-3 py-1 text-xs font-bold text-white">
                      <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
                      REC {String(Math.floor(recordSeconds / 60)).padStart(2, '0')}:
                      {String(recordSeconds % 60).padStart(2, '0')}
                    </div>
                  )}

                  {/* Countdown Overlay */}
                  {activeCountdown !== null && (
                    <div className="absolute inset-0 flex items-center justify-center bg-black/40">
                      <span className="text-7xl font-bold text-white">{activeCountdown}</span>
                    </div>
                  )}
                </div>

                {/* Pro Camera Controls Bar */}
                <div className="rounded-2xl bg-[#F5F5F7] p-3 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleFlipCamera}
                        disabled={isRecording}
                        className="inline-flex items-center gap-1 rounded-xl bg-white px-3 py-2 text-xs font-semibold text-[#1D1D1F] border border-black/10 disabled:opacity-45"
                      >
                        <FlipHorizontal className="h-3.5 w-3.5" />
                        Flip
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowGrid((g) => !g)}
                        className={`inline-flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-semibold border ${
                          showGrid
                            ? 'bg-[#16A34A] text-white border-[#16A34A]'
                            : 'bg-white text-[#1D1D1F] border-black/10'
                        }`}
                      >
                        <Grid3X3 className="h-3.5 w-3.5" />
                        Grid
                      </button>

                      {torchSupported && (
                        <button
                          type="button"
                          onClick={() => void handleTorchToggle()}
                          className={`inline-flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-semibold border ${
                            torchOn
                              ? 'bg-[#FF9500] text-white border-[#FF9500]'
                              : 'bg-white text-[#1D1D1F] border-black/10'
                          }`}
                        >
                          <Zap className="h-3.5 w-3.5" />
                          Flash
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5">
                      {/* Timer Selector */}
                      <button
                        type="button"
                        disabled={isRecording}
                        onClick={() =>
                          setCountdownSec((c) => (c === 0 ? 3 : c === 3 ? 5 : 0))
                        }
                        className="inline-flex items-center gap-1 rounded-xl bg-white px-3 py-2 text-xs font-semibold text-[#1D1D1F] border border-black/10 disabled:opacity-45"
                      >
                        <Timer className="h-3.5 w-3.5 text-[#16A34A]" />
                        {countdownSec === 0 ? 'Timer Off' : `${countdownSec}s`}
                      </button>

                      {/* FPS Selector */}
                      <button
                        type="button"
                        disabled={isRecording}
                        onClick={() => handleFpsChange(targetFps === 60 ? 30 : 60)}
                        className="rounded-xl bg-white px-3 py-2 text-xs font-semibold text-[#1D1D1F] border border-black/10 disabled:opacity-45"
                      >
                        {targetFps} fps
                      </button>
                    </div>
                  </div>

                  {/* Zoom Slider */}
                  <div className="flex items-center gap-3 text-xs">
                    <span className="font-semibold text-[#6E6E73] w-14">
                      Zoom {zoomValue.toFixed(1)}x
                    </span>
                    <input
                      type="range"
                      min={zoomRange.min}
                      max={zoomRange.max}
                      step={zoomRange.step}
                      value={zoomValue}
                      onChange={(e) => void handleZoomChange(Number(e.target.value))}
                      className="flex-1 accent-[#16A34A]"
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant={isRecording ? 'danger' : 'primary'}
                      size="lg"
                      onClick={handleRecordClick}
                      className="flex-1"
                    >
                      {isRecording ? (
                        <>
                          <Square className="h-4 w-4 fill-current" />
                          Stop Recording
                        </>
                      ) : (
                        <>
                          <Video className="h-4 w-4" />
                          {countdownSec > 0 ? `Start (${countdownSec}s Timer)` : 'Start Recording'}
                        </>
                      )}
                    </Button>
                    <Button type="button" variant="outline" onClick={stopCameraStream}>
                      Close
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {/* Recorded / Uploaded Video Review with Slow-Mo & Frame Step */}
            {videoUrl && !cameraOpen && (
              <div className="space-y-3">
                <div className="relative rounded-2xl overflow-hidden bg-black">
                  <video
                    ref={videoRef}
                    src={videoUrl}
                    playsInline
                    onPlay={() => {
                      setIsPlaying(true);
                      rafRef.current = requestAnimationFrame(drawFrame);
                    }}
                    onPause={() => setIsPlaying(false)}
                    className="w-full max-h-80 object-contain"
                  />
                  <canvas
                    ref={canvasRef}
                    className="pointer-events-none absolute inset-0 h-full w-full object-contain"
                  />
                </div>

                {/* Slow-Motion & Frame-Step Controls */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#F5F5F7] p-2.5">
                  <div className="flex items-center gap-1.5">
                    <Button size="sm" variant="outline" onClick={() => stepFrame(-0.033)}>
                      <SkipBack className="h-3.5 w-3.5" />
                      -1f
                    </Button>
                    <Button size="sm" onClick={togglePlayPause}>
                      {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                      {isPlaying ? 'Pause' : 'Play'}
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => stepFrame(0.033)}>
                      +1f
                      <SkipForward className="h-3.5 w-3.5" />
                    </Button>
                  </div>

                  <div className="flex items-center gap-1">
                    {([0.25, 0.5, 1] as const).map((rate) => (
                      <button
                        key={rate}
                        type="button"
                        onClick={() => changePlaybackRate(rate)}
                        className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                          playbackRate === rate
                            ? 'bg-[#16A34A] text-white'
                            : 'bg-white text-[#1D1D1F] border border-black/10'
                        }`}
                      >
                        {rate}x
                      </button>
                    ))}
                  </div>
                </div>

                {/* Manual Phase Confirmation Controls */}
                <div className="flex flex-wrap items-center gap-2">
                  <Button size="sm" variant="outline" onClick={() => markPhase('bfc')}>
                    Mark BFC ({bfcMs !== undefined ? `${bfcMs}ms` : '—'})
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => markPhase('ffc')}>
                    Mark FFC ({ffcMs !== undefined ? `${ffcMs}ms` : '—'})
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => markPhase('release')}>
                    Mark Release ({releaseMs !== undefined ? `${releaseMs}ms` : '—'})
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Metrics & Save Card */}
        <Card>
          <CardHeader>
            <CardTitle>2D Estimates &amp; Observations</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            <div className="flex items-center gap-2 rounded-xl bg-[#F5F5F7] px-3 py-2">
              <Info className="h-4 w-4 text-[#6E6E73]" />
              <span>
                Phase Source:{' '}
                <strong className="uppercase">{phaseSource.replace('_', ' ')}</strong>
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl border border-black/[0.06] p-3">
                <div className="text-[#6E6E73]">Shoulder Tilt</div>
                <div className="text-lg font-bold tabular-nums text-[#1D1D1F]">
                  {metrics ? `${metrics.shoulderAlignmentDeg}°` : '—'}
                </div>
              </div>
              <div className="rounded-xl border border-black/[0.06] p-3">
                <div className="text-[#6E6E73]">Hip Alignment</div>
                <div className="text-lg font-bold tabular-nums text-[#1D1D1F]">
                  {metrics ? `${metrics.hipAlignmentDeg}°` : '—'}
                </div>
              </div>
              <div className="rounded-xl border border-black/[0.06] p-3">
                <div className="text-[#6E6E73]">Front Knee</div>
                <div className="text-lg font-bold tabular-nums text-[#1D1D1F]">
                  {metrics ? `${metrics.frontKneeAngleDeg}°` : '—'}
                </div>
              </div>
              <div className="rounded-xl border border-black/[0.06] p-3">
                <div className="text-[#6E6E73]">Trunk Lean</div>
                <div className="text-lg font-bold tabular-nums text-[#1D1D1F]">
                  {metrics ? `${metrics.trunkLeanDeg}°` : '—'}
                </div>
              </div>
            </div>

            <div>
              <label className="block font-semibold text-[#1D1D1F] mb-1">
                Coach Observations
              </label>
              <textarea
                rows={3}
                value={observations}
                onChange={(e) => setObservations(e.target.value)}
                placeholder="Note front-arm pull, hip-shoulder separation, or brace..."
                className="w-full rounded-xl border border-black/10 bg-[#F5F5F7] p-2.5 text-xs focus:bg-white focus:border-[#16A34A] focus:outline-none"
              />
            </div>

            <Button onClick={handleSaveAnalysis} className="w-full" disabled={!selectedId}>
              Save Analysis Metadata
            </Button>

            {savedMsg && (
              <div className="flex items-start gap-2 rounded-xl bg-[#34C759]/10 border border-[#34C759]/25 p-2.5 text-[#1B7A34]">
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{savedMsg}</span>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Saved Action Analyses History */}
      <Card>
        <CardHeader>
          <CardTitle>Saved Action Check History</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-xs">
          {playerHistory.length === 0 ? (
            <p className="text-[#6E6E73]">No saved action analyses for this bowler yet.</p>
          ) : (
            playerHistory.map((a) => (
              <div key={a.id} className="rounded-xl border border-black/[0.06] p-3 space-y-1">
                <div className="flex items-center justify-between font-semibold text-[#1D1D1F]">
                  <span>
                    {a.recordedDate} • {a.coachConfirmed ? 'Coach Confirmed' : 'Automated Estimate'}
                  </span>
                  <span>
                    Knee: {a.frontKneeAngleDeg ?? '—'}° • Trunk: {a.trunkLeanDeg ?? '—'}°
                  </span>
                </div>
                <p className="text-[#6E6E73]">{a.observations}</p>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
};
