import React, { useEffect, useRef, useState } from 'react';
import { FilesetResolver, PoseLandmarker } from '@mediapipe/tasks-vision';
import { Camera, CheckCircle2, Info, Shield, Square, Upload, Video } from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import { t } from '@/i18n/translations';
import { computePoseMetrics2D, type Point2D, type PoseMetrics2D } from '@/lib/pose-geometry';
import { formatDisplayDate, toIsoDate } from '@/lib/utils';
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
  const [cameraOpen, setCameraOpen] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const livePreviewRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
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
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
      }
    };
  }, []);

  const stopCameraStream = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
    setIsRecording(false);
  };

  const openPhoneCamera = async () => {
    setCameraError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera API is unavailable in this browser. Please use Upload Video.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      requestAnimationFrame(() => {
        if (livePreviewRef.current) {
          livePreviewRef.current.srcObject = stream;
        }
      });
    } catch (err) {
      setCameraError(
        err instanceof Error
          ? `Camera access denied: ${err.message}`
          : 'Could not access phone camera.'
      );
    }
  };

  const startRecording = () => {
    if (!streamRef.current) return;
    chunksRef.current = [];
    const recorder = new MediaRecorder(streamRef.current);
    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunksRef.current.push(ev.data);
    };
    recorder.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'video/webm' });
      if (videoUrl) URL.revokeObjectURL(videoUrl);
      setVideoUrl(URL.createObjectURL(blob));
      setSavedMsg(null);
      stopCameraStream();
    };
    recorderRef.current = recorder;
    recorder.start();
    setIsRecording(true);
  };

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    const localObjectUrl = URL.createObjectURL(file);
    setVideoUrl(localObjectUrl);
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

      if (landmarker && !video.paused && !video.ended) {
        const result = landmarker.detectForVideo(video, performance.now());
        const pose = result.landmarks?.[0] as Point2D[] | undefined;
        if (pose && pose.length >= 29) {
          // Skeleton lines
          ctx.strokeStyle = '#06B6D4';
          ctx.lineWidth = 3;
          for (const [a, b] of POSE_CONNECTIONS) {
            const pa = pose[a];
            const pb = pose[b];
            ctx.beginPath();
            ctx.moveTo(pa.x * canvas.width, pa.y * canvas.height);
            ctx.lineTo(pb.x * canvas.width, pb.y * canvas.height);
            ctx.stroke();
          }

          // Shoulder & Hip alignment highlight lines
          ctx.strokeStyle = '#F59E0B';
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
            // Simple heuristic estimate for release when wrist (16) rises above shoulder (12)
            if (pose[16].y < pose[12].y && releaseMs === undefined) {
              setReleaseMs(Math.round(video.currentTime * 1000));
            }
          }
        }
      }
    }

    if (!video.paused && !video.ended) {
      rafRef.current = requestAnimationFrame(drawFrame);
    }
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
    saveActionAnalysis({
      playerId: selectedId,
      coachProfileId: currentUser?.id,
      recordedDate: toIsoDate(),
      fps: 30,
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
    setSavedMsg(
      'Analysis metadata saved! Original video remained strictly on-device and was NOT uploaded.'
    );
  };

  const playerHistory = actionAnalyses.filter((a) => a.playerId === selectedId);

  return (
    <div className="space-y-6">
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
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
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

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <Camera className="h-5 w-5 text-[#16A34A]" />
              Side-On Video & Pose Skeleton Overlay
            </CardTitle>
            <span className="text-xs text-slate-500">
              MediaPipe:{' '}
              {modelStatus === 'ready'
                ? 'Ready (On-Device)'
                : modelStatus === 'loading'
                  ? 'Loading WASM...'
                  : 'Offline / Fallback'}
            </span>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-black/15 bg-[#F5F5F7] p-5 cursor-pointer hover:border-[#16A34A] transition-colors">
                <Upload className="h-6 w-6 text-[#16A34A] mb-1.5" />
                <span className="text-sm font-semibold text-[#1D1D1F]">
                  Upload Bowling Video
                </span>
                <span className="text-xs text-[#6E6E73]">Gallery / Files (MP4, MOV)</span>
                <input
                  type="file"
                  accept="video/*"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>

              <button
                type="button"
                onClick={() => void openPhoneCamera()}
                className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#16A34A]/40 bg-[#16A34A]/[0.05] p-5 cursor-pointer hover:border-[#16A34A] transition-all active:scale-[0.98]"
              >
                <Video className="h-6 w-6 text-[#16A34A] mb-1.5" />
                <span className="text-sm font-semibold text-[#1D1D1F]">
                  Record with PhoneCam
                </span>
                <span className="text-xs text-[#6E6E73]">In-app side-on camera</span>
              </button>
            </div>

            {cameraError && (
              <div className="rounded-xl border border-[#FF3B30]/30 bg-[#FF3B30]/10 p-3 text-xs text-[#C92117]">
                {cameraError}
              </div>
            )}

            {cameraOpen && (
              <div className="space-y-3 rounded-2xl border border-black/10 bg-black p-3">
                <video
                  ref={livePreviewRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full max-h-80 rounded-xl object-contain"
                />
                <div className="flex items-center justify-center gap-3">
                  {!isRecording ? (
                    <Button type="button" onClick={startRecording}>
                      <Camera className="h-4 w-4" />
                      Start Recording
                    </Button>
                  ) : (
                    <Button type="button" variant="danger" onClick={stopRecording}>
                      <Square className="h-4 w-4" />
                      Stop &amp; Analyze
                    </Button>
                  )}
                  <Button type="button" variant="outline" onClick={stopCameraStream}>
                    Cancel
                  </Button>
                </div>
              </div>
            )}

            {videoUrl && (
              <div className="space-y-3">
                <div className="relative rounded-xl overflow-hidden bg-black">
                  <video
                    ref={videoRef}
                    src={videoUrl}
                    controls
                    playsInline
                    onPlay={() => {
                      rafRef.current = requestAnimationFrame(drawFrame);
                    }}
                    className="w-full max-h-80 object-contain"
                  />
                  <canvas
                    ref={canvasRef}
                    className="pointer-events-none absolute inset-0 h-full w-full object-contain"
                  />
                </div>

                {/* Manual Phase Confirmation Controls */}
                <div className="flex flex-wrap items-center gap-2">
                  <Button size="sm" variant="outline" onClick={() => markPhase('bfc')}>
                    Mark Back-Foot Contact ({bfcMs !== undefined ? `${bfcMs}ms` : '—'})
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => markPhase('ffc')}>
                    Mark Front-Foot Contact ({ffcMs !== undefined ? `${ffcMs}ms` : '—'})
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => markPhase('release')}>
                    Mark Ball Release ({releaseMs !== undefined ? `${releaseMs}ms` : '—'})
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Metrics & Save Card */}
        <Card>
          <CardHeader>
            <CardTitle>2D Estimates & Observations</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-xs">
            <div className="flex items-center gap-2 rounded-lg bg-slate-100 px-3 py-2">
              <Info className="h-4 w-4 text-slate-600" />
              <span>
                Phase Source:{' '}
                <strong className="uppercase">{phaseSource.replace('_', ' ')}</strong>
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-lg border border-slate-200 p-2.5">
                <div className="text-slate-500">Shoulder Tilt</div>
                <div className="text-base font-bold text-slate-900">
                  {metrics ? `${metrics.shoulderAlignmentDeg}°` : '—'}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 p-2.5">
                <div className="text-slate-500">Hip Alignment</div>
                <div className="text-base font-bold text-slate-900">
                  {metrics ? `${metrics.hipAlignmentDeg}°` : '—'}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 p-2.5">
                <div className="text-slate-500">Front Knee</div>
                <div className="text-base font-bold text-slate-900">
                  {metrics ? `${metrics.frontKneeAngleDeg}°` : '—'}
                </div>
              </div>
              <div className="rounded-lg border border-slate-200 p-2.5">
                <div className="text-slate-500">Trunk Lean</div>
                <div className="text-base font-bold text-slate-900">
                  {metrics ? `${metrics.trunkLeanDeg}°` : '—'}
                </div>
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Coach Observations
              </label>
              <textarea
                rows={3}
                value={observations}
                onChange={(e) => setObservations(e.target.value)}
                placeholder="Note front-arm pull, hip-shoulder separation, or brace..."
                className="w-full rounded-lg border border-slate-300 p-2 text-xs"
              />
            </div>

            <Button onClick={handleSaveAnalysis} className="w-full" disabled={!selectedId}>
              Save Analysis Metadata
            </Button>

            {savedMsg && (
              <div className="flex items-start gap-2 rounded-lg bg-emerald-50 border border-emerald-200 p-2.5 text-emerald-800">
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
          <CardTitle>Saved Action Check History (Metadata Only)</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-xs">
          {playerHistory.length === 0 ? (
            <p className="text-slate-500">No saved action analyses for this bowler yet.</p>
          ) : (
            playerHistory.map((a) => (
              <div key={a.id} className="rounded-lg border border-slate-200 p-3 space-y-1">
                <div className="flex items-center justify-between font-semibold text-slate-900">
                  <span>
                    {formatDisplayDate(a.recordedDate)} •{' '}
                    {a.coachConfirmed ? 'Coach Confirmed' : 'Automated Estimate'}
                  </span>
                  <span>
                    Knee: {a.frontKneeAngleDeg ?? '—'}° • Trunk: {a.trunkLeanDeg ?? '—'}°
                  </span>
                </div>
                <p className="text-slate-600">{a.observations}</p>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
};
