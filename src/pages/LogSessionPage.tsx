import React, { useState } from 'react';
import { ClipboardPlus, Users } from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import { t } from '@/i18n/translations';
import { ballsToOversDisplay, toIsoDate } from '@/lib/utils';
import { Button, Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Primitives';
import type { SessionType } from '@/types/domain';

export const LogSessionPage: React.FC = () => {
  const { language, currentUser, authorizedPassports, organisations, logSession } = useAppData();

  const [bulkMode, setBulkMode] = useState(false);
  const [playerId, setPlayerId] = useState(authorizedPassports[0]?.id ?? '');
  const [selectedBulkIds, setSelectedBulkIds] = useState<string[]>([]);
  const [organisationId, setOrganisationId] = useState(organisations[0]?.id ?? '');
  const [sessionDate, setSessionDate] = useState(toIsoDate());
  const [sessionType, setSessionType] = useState<SessionType>('net_practice');
  const [deliveries, setDeliveries] = useState(36);
  const [effortRating, setEffortRating] = useState(7);
  const [notes, setNotes] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const selectedId = playerId || authorizedPassports[0]?.id || '';

  const toggleBulkPlayer = (id: string) => {
    setSelectedBulkIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targets = bulkMode ? selectedBulkIds : selectedId ? [selectedId] : [];
    if (targets.length === 0) {
      setFeedback('Please select at least one bowler.');
      return;
    }

    let lastMsg = '';
    for (const pid of targets) {
      const res = await logSession({
        playerId: pid,
        organisationId,
        sessionDate,
        sessionType,
        deliveries,
        effortRating,
        notes: notes || undefined,
        awaitingCoachConfirmation: currentUser?.role === 'bowler',
      });
      lastMsg = res.message;
    }
    setFeedback(
      targets.length > 1
        ? `Logged ${deliveries} balls for ${targets.length} bowlers. ${lastMsg}`
        : lastMsg
    );
    setNotes('');
  };

  const quickPresets = [18, 24, 36, 48, 60];

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1D1D1F]">
            {t(language, 'navLogSession')}
          </h1>
          <p className="text-sm text-[#6E6E73]">
            15-second workload capture. Works offline and syncs automatically.
          </p>
        </div>

        {currentUser?.role === 'coach' && authorizedPassports.length > 1 && (
          <Button
            type="button"
            variant={bulkMode ? 'secondary' : 'outline'}
            size="sm"
            onClick={() => setBulkMode((v) => !v)}
          >
            <Users className="h-4 w-4" />
            {bulkMode ? 'Single Player Mode' : 'Bulk Squad Log'}
          </Button>
        )}
      </div>

      {feedback && (
        <div className="rounded-xl border border-cyan-200 bg-cyan-50 px-4 py-3 text-sm font-medium text-cyan-900">
          {feedback}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ClipboardPlus className="h-5 w-5 text-[#16A34A]" />
            {bulkMode ? 'Bulk Squad Session Log' : 'Session Details'}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            {bulkMode ? (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-2">
                  Select Authorised Bowlers
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {authorizedPassports.map((p) => (
                    <label
                      key={p.id}
                      className="flex items-center gap-2 rounded-lg border border-slate-200 p-2.5 text-sm cursor-pointer hover:bg-slate-50"
                    >
                      <input
                        type="checkbox"
                        checked={selectedBulkIds.includes(p.id)}
                        onChange={() => toggleBulkPlayer(p.id)}
                      />
                      <span className="font-medium text-slate-900">{p.fullName}</span>
                    </label>
                  ))}
                </div>
              </div>
            ) : (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Player</label>
                <select
                  value={selectedId}
                  onChange={(e) => setPlayerId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {authorizedPassports.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.fullName} ({p.passportCode})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Date</label>
                <input
                  type="date"
                  value={sessionDate}
                  onChange={(e) => setSessionDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Session Type
                </label>
                <select
                  value={sessionType}
                  onChange={(e) => setSessionType(e.target.value as SessionType)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="match">Match</option>
                  <option value="net_practice">Net practice</option>
                  <option value="training">Training</option>
                  <option value="academy_session">Academy session</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Organisation
                </label>
                <select
                  value={organisationId}
                  onChange={(e) => setOrganisationId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {organisations.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-700">
                  Number of Deliveries ({ballsToOversDisplay(deliveries)})
                </label>
                <div className="flex gap-1.5">
                  {quickPresets.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setDeliveries(preset)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-semibold border transition-all active:scale-95 ${
                        deliveries === preset
                          ? 'bg-[#16A34A] text-white border-[#16A34A]'
                          : 'bg-[#F5F5F7] text-[#1D1D1F] border-black/10'
                      }`}
                    >
                      {preset}b
                    </button>
                  ))}
                </div>
              </div>
              <input
                type="number"
                min={1}
                max={300}
                required
                value={deliveries}
                onChange={(e) => setDeliveries(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Session Effort Rating (RPE): {effortRating}/10
              </label>
              <input
                type="range"
                min={1}
                max={10}
                value={effortRating}
                onChange={(e) => setEffortRating(Number(e.target.value))}
                className="w-full accent-[#16A34A]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Optional Notes
              </label>
              <input
                type="text"
                placeholder="Spell rhythm, seam position, surface notes..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <Button type="submit" size="lg" className="w-full">
              {currentUser?.role === 'bowler'
                ? 'Submit Log (Awaiting Coach Confirmation)'
                : 'Save Session & Update Workload'}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
};
