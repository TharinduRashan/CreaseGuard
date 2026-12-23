import React, { useState } from 'react';
import { AlertOctagon, CheckCircle2, HeartPulse } from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import { t } from '@/i18n/translations';
import { formatDisplayDate } from '@/lib/utils';
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  SyncStatusBadge,
} from '@/components/ui/Primitives';
import type { PainLevel, SleepQuality } from '@/types/domain';

export const CheckInPage: React.FC = () => {
  const { language, authorizedPassports, checkIns, recordCheckIn } = useAppData();

  const [playerId, setPlayerId] = useState(authorizedPassports[0]?.id ?? '');
  const [lowerBackPain, setLowerBackPain] = useState<PainLevel>('none');
  const [muscleSoreness, setMuscleSoreness] = useState<PainLevel>('none');
  const [sleepQuality, setSleepQuality] = useState<SleepQuality>('good');
  const [whileBowling, setWhileBowling] = useState(false);
  const [submittedState, setSubmittedState] = useState<{
    done: boolean;
    criticalStop: boolean;
  } | null>(null);

  const selectedId = playerId || authorizedPassports[0]?.id || '';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId) return;
    const res = await recordCheckIn({
      playerId: selectedId,
      lowerBackPain,
      muscleSoreness,
      sleepQuality,
      whileBowling,
    });
    setSubmittedState({ done: true, criticalStop: res.criticalStop });
  };

  const painOptions: Array<{ value: PainLevel; label: string }> = [
    { value: 'none', label: 'No pain' },
    { value: 'mild', label: 'Mild pain' },
    { value: 'moderate', label: 'Moderate pain' },
    { value: 'severe', label: 'Severe pain' },
  ];

  const sorenessOptions: Array<{ value: PainLevel; label: string }> = [
    { value: 'none', label: 'None' },
    { value: 'mild', label: 'Mild' },
    { value: 'moderate', label: 'Moderate' },
    { value: 'severe', label: 'Severe' },
  ];

  const sleepOptions: Array<{ value: SleepQuality; label: string }> = [
    { value: 'good', label: 'Good' },
    { value: 'average', label: 'Average' },
    { value: 'poor', label: 'Poor' },
  ];

  const recentForPlayer = checkIns.filter((c) => c.playerId === selectedId).slice(0, 5);

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1D1D1F]">
          {t(language, 'navCheckIn')}
        </h1>
        <p className="text-sm text-[#6E6E73]">
          20-second pre-session wellness check. Not a medical diagnosis.
        </p>
      </div>

      {submittedState?.criticalStop && (
        <div className="rounded-xl border-2 border-red-600 bg-red-50 p-5 text-red-900 flex items-start gap-3">
          <AlertOctagon className="h-7 w-7 shrink-0 text-red-600" />
          <div className="space-y-1">
            <div className="text-base font-extrabold">{t(language, 'stopBowlingWarning')}</div>
            <p className="text-xs text-red-800">
              Critical alerts have been generated for the player, parent/guardian, and all linked
              authorised coaches.
            </p>
          </div>
        </div>
      )}

      {submittedState && !submittedState.criticalStop && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-emerald-900 flex items-center gap-3 text-sm">
          <CheckCircle2 className="h-5 w-5 text-emerald-600" />
          Check-in recorded. Always respect age-group workload limits even when feeling pain-free.
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <HeartPulse className="h-5 w-5 text-[#16A34A]" />
            Quick Check-In
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-5">
            {authorizedPassports.length > 1 && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Bowler</label>
                <select
                  value={selectedId}
                  onChange={(e) => setPlayerId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {authorizedPassports.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.fullName}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-sm font-semibold text-slate-900 mb-2">
                1. Are you experiencing lower-back pain?
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {painOptions.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setLowerBackPain(opt.value)}
                    className={`rounded-xl border px-3 py-3 min-h-[46px] text-xs font-semibold transition-all active:scale-[0.97] ${
                      lowerBackPain === opt.value
                        ? opt.value === 'none'
                          ? 'border-emerald-500 bg-emerald-50 text-emerald-800 shadow-sm'
                          : 'border-red-500 bg-red-50 text-red-800 shadow-sm'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <label className="mt-2.5 inline-flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={whileBowling}
                  onChange={(e) => setWhileBowling(e.target.checked)}
                  className="rounded border-slate-300"
                />
                Pain occurred while bowling / during current session
              </label>
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-900 mb-2">
                2. Are you experiencing muscle soreness?
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {sorenessOptions.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setMuscleSoreness(opt.value)}
                    className={`rounded-xl border px-3 py-3 min-h-[46px] text-xs font-semibold transition-all active:scale-[0.97] ${
                      muscleSoreness === opt.value
                        ? 'border-[#16A34A] bg-[#16A34A]/10 text-[#15803D]'
                        : 'border-black/10 bg-white text-[#1D1D1F] hover:bg-[#F5F5F7]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-sm font-semibold text-slate-900 mb-2">
                3. How was your sleep?
              </label>
              <div className="grid grid-cols-3 gap-2">
                {sleepOptions.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setSleepQuality(opt.value)}
                    className={`rounded-xl border px-3 py-3 min-h-[46px] text-xs font-semibold transition-all active:scale-[0.97] ${
                      sleepQuality === opt.value
                        ? 'border-[#16A34A] bg-[#16A34A]/10 text-[#15803D]'
                        : 'border-black/10 bg-white text-[#1D1D1F] hover:bg-[#F5F5F7]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <Button type="submit" size="lg" className="w-full" disabled={!selectedId}>
              Submit Check-In
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Recent Check-In History</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {recentForPlayer.map((c) => (
            <div
              key={c.id}
              className="flex items-center justify-between rounded-lg border border-slate-100 p-3 text-xs"
            >
              <div>
                <span className="font-semibold text-slate-900">
                  {formatDisplayDate(c.recordedAt)}
                </span>
                <span className="text-slate-600 ml-2">
                  Back: {c.lowerBackPain} • Soreness: {c.muscleSoreness} • Sleep: {c.sleepQuality}
                </span>
              </div>
              <SyncStatusBadge status={c.syncStatus} />
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
};
