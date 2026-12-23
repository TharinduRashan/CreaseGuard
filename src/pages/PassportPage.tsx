import React, { useMemo, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  AlertTriangle,
  Building2,
  Check,
  ChevronRight,
  QrCode,
  ShieldCheck,
  ShieldOff,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAppData } from '@/context/AppDataContext';
import { t } from '@/i18n/translations';
import { ballsToOversDisplay, calculateAge, formatDisplayDate, isUnder18 } from '@/lib/utils';
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  ReadinessPill,
  SyncStatusBadge,
} from '@/components/ui/Primitives';

type PassportTab = 'overview' | 'sessions' | 'access';

export const PassportPage: React.FC = () => {
  const {
    mode,
    language,
    currentUser,
    authorizedPassports,
    organisations,
    consents,
    accessRequests,
    sessions,
    alerts,
    auditLogs,
    guidelinePacks,
    getPlayerWorkload,
    createMyPassport,
    requestCoachAccessByQr,
    respondToAccessRequest,
    revokeConsent,
    confirmSession,
    acknowledgeAlert,
  } = useAppData();

  const [activeTab, setActiveTab] = useState<PassportTab>('overview');
  const [selectedPlayerId, setSelectedPlayerId] = useState<string>('');
  const [qrInput, setQrInput] = useState('');
  const [qrOrgId, setQrOrgId] = useState(organisations[0]?.id ?? '');
  const [qrNotes, setQrNotes] = useState('');
  const [qrMessage, setQrMessage] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  // Onboarding state for new live Supabase bowlers
  const [dob, setDob] = useState('2010-05-14');
  const [battingStyle, setBattingStyle] = useState('Right-hand bat');
  const [bowlingStyle, setBowlingStyle] = useState('Right-arm fast');
  const [bowlingArm, setBowlingArm] = useState<'right' | 'left'>('right');
  const [packCode, setPackCode] = useState('ECB_JUNIOR');
  const [emergencyName, setEmergencyName] = useState('');
  const [emergencyPhone, setEmergencyPhone] = useState('');

  const activePassport = useMemo(() => {
    if (authorizedPassports.length === 0) return null;
    return authorizedPassports.find((p) => p.id === selectedPlayerId) ?? authorizedPassports[0];
  }, [authorizedPassports, selectedPlayerId]);

  const workload = useMemo(
    () => (activePassport ? getPlayerWorkload(activePassport.id) : null),
    [activePassport, getPlayerWorkload]
  );

  const playerConsents = useMemo(
    () =>
      activePassport
        ? consents.filter((c) => c.playerId === activePassport.id && !c.revokedAt)
        : [],
    [activePassport, consents]
  );

  const playerRequests = useMemo(() => {
    if (!currentUser) return [];
    if (currentUser.role === 'bowler' && activePassport) {
      return accessRequests.filter(
        (r) => r.playerId === activePassport.id && r.status === 'pending_player'
      );
    }
    if (currentUser.role === 'parent') {
      const childIds = new Set(authorizedPassports.map((p) => p.id));
      return accessRequests.filter((r) => childIds.has(r.playerId) && r.status === 'pending_parent');
    }
    return [];
  }, [currentUser, activePassport, accessRequests, authorizedPassports]);

  const playerSessions = useMemo(
    () =>
      activePassport
        ? sessions
            .filter((s) => s.playerId === activePassport.id)
            .sort((a, b) => b.sessionDate.localeCompare(a.sessionDate))
        : [],
    [activePassport, sessions]
  );

  const playerAlerts = useMemo(
    () => (activePassport ? alerts.filter((a) => a.playerId === activePassport.id) : []),
    [activePassport, alerts]
  );

  const linkedOrgs = useMemo(() => {
    if (!activePassport) return [];
    const orgIds = new Set<string>();
    if (activePassport.primaryOrganisationId) orgIds.add(activePassport.primaryOrganisationId);
    for (const c of playerConsents) orgIds.add(c.organisationId);
    return organisations.filter((o) => orgIds.has(o.id));
  }, [activePassport, playerConsents, organisations]);

  const handleQrSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await requestCoachAccessByQr({
      qrToken: qrInput,
      organisationId: qrOrgId,
      requestedView: true,
      requestedLog: true,
      notes: qrNotes,
    });
    setQrMessage(res.message);
    if (res.ok) {
      setQrInput('');
      setQrNotes('');
    }
  };

  const handleCreatePassport = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await createMyPassport({
      dateOfBirth: dob,
      battingStyle,
      bowlingStyle,
      bowlingArm,
      primaryOrganisationId: organisations[0]?.id,
      emergencyContactName: emergencyName || undefined,
      emergencyContactPhone: emergencyPhone || undefined,
      guidelinePackCode: packCode,
    });
    setActionMsg(res.message);
  };

  return (
    <div className="space-y-5">
      {/* Clean Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1D1D1F]">
            {t(language, 'navPassport')}
          </h1>
          <p className="text-sm text-[#6E6E73]">
            Player-owned workload &amp; readiness summary
          </p>
        </div>

        {authorizedPassports.length > 1 && (
          <select
            aria-label="Select Authorised Bowler"
            value={activePassport?.id ?? ''}
            onChange={(e) => setSelectedPlayerId(e.target.value)}
            className="rounded-xl border border-black/10 bg-white px-3.5 py-2.5 text-sm font-semibold text-[#1D1D1F] shadow-2xs"
          >
            {authorizedPassports.map((p) => (
              <option key={p.id} value={p.id}>
                {p.fullName}
              </option>
            ))}
          </select>
        )}
      </div>

      {actionMsg && (
        <div className="rounded-2xl border border-[#16A34A]/25 bg-[#16A34A]/10 px-4 py-3 text-sm font-medium text-[#15803D]">
          {actionMsg}
        </div>
      )}

      {/* Pending Access Requests (Always surfaced cleanly when action needed) */}
      {playerRequests.length > 0 && (
        <Card className="border-[#FF9500]/40 bg-[#FF9500]/[0.06]">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-[#B25E00]">
              <ShieldCheck className="h-5 w-5 text-[#FF9500]" />
              {currentUser?.role === 'parent'
                ? 'Parent Co-Approval Required'
                : 'Coach Access Request'}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {playerRequests.map((req) => (
              <div
                key={req.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-white p-3.5 border border-black/[0.06]"
              >
                <div>
                  <div className="text-sm font-semibold text-[#1D1D1F]">{req.coachName}</div>
                  <div className="text-xs text-[#6E6E73]">{req.organisationName}</div>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    onClick={() => {
                      void respondToAccessRequest(
                        req.id,
                        currentUser?.role === 'parent' ? 'parent' : 'player',
                        true
                      ).then((res) => setActionMsg(res.message));
                    }}
                  >
                    <Check className="h-4 w-4" />
                    {currentUser?.role === 'parent' ? 'Co-Approve' : 'Approve'}
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      void respondToAccessRequest(
                        req.id,
                        currentUser?.role === 'parent' ? 'parent' : 'player',
                        false
                      ).then((res) => setActionMsg(res.message));
                    }}
                  >
                    <X className="h-4 w-4" />
                    Decline
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Coach QR Scanner / Request Access Card */}
      {currentUser?.role === 'coach' && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <QrCode className="h-5 w-5 text-[#16A34A]" />
              Request Bowler Access via QR
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleQrSubmit} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                required
                placeholder="Paste Player QR Token"
                value={qrInput}
                onChange={(e) => setQrInput(e.target.value)}
                className="rounded-xl border border-black/10 bg-[#F5F5F7] px-3.5 py-2.5 text-sm focus:bg-white focus:border-[#16A34A] focus:outline-none"
              />
              <select
                value={qrOrgId}
                onChange={(e) => setQrOrgId(e.target.value)}
                className="rounded-xl border border-black/10 bg-[#F5F5F7] px-3.5 py-2.5 text-sm"
              >
                {organisations.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
              <Button type="submit">Request Access</Button>
            </form>
            {qrMessage && (
              <p className="mt-2.5 text-sm font-medium text-[#15803D]">{qrMessage}</p>
            )}
          </CardContent>
        </Card>
      )}

      {!activePassport || !workload ? (
        mode === 'supabase' && currentUser?.role === 'bowler' ? (
          <Card>
            <CardHeader>
              <CardTitle>Create Your Bowling Passport</CardTitle>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={handleCreatePassport}
                className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm"
              >
                <div>
                  <label className="block text-xs font-semibold text-[#6E6E73] mb-1">
                    Date of Birth
                  </label>
                  <input
                    type="date"
                    required
                    value={dob}
                    onChange={(e) => setDob(e.target.value)}
                    className="w-full rounded-xl border border-black/10 bg-[#F5F5F7] px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#6E6E73] mb-1">
                    Guideline Pack
                  </label>
                  <select
                    value={packCode}
                    onChange={(e) => setPackCode(e.target.value)}
                    className="w-full rounded-xl border border-black/10 bg-[#F5F5F7] px-3.5 py-2.5 text-sm"
                  >
                    {guidelinePacks.map((gp) => (
                      <option key={gp.code} value={gp.code}>
                        {gp.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#6E6E73] mb-1">
                    Bowling Style
                  </label>
                  <input
                    type="text"
                    required
                    value={bowlingStyle}
                    onChange={(e) => setBowlingStyle(e.target.value)}
                    className="w-full rounded-xl border border-black/10 bg-[#F5F5F7] px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#6E6E73] mb-1">
                    Bowling Arm
                  </label>
                  <select
                    value={bowlingArm}
                    onChange={(e) => setBowlingArm(e.target.value as 'right' | 'left')}
                    className="w-full rounded-xl border border-black/10 bg-[#F5F5F7] px-3.5 py-2.5 text-sm"
                  >
                    <option value="right">Right</option>
                    <option value="left">Left</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#6E6E73] mb-1">
                    Batting Style
                  </label>
                  <input
                    type="text"
                    value={battingStyle}
                    onChange={(e) => setBattingStyle(e.target.value)}
                    className="w-full rounded-xl border border-black/10 bg-[#F5F5F7] px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#6E6E73] mb-1">
                    Emergency Contact Name
                  </label>
                  <input
                    type="text"
                    value={emergencyName}
                    onChange={(e) => setEmergencyName(e.target.value)}
                    placeholder="Parent or guardian name"
                    className="w-full rounded-xl border border-black/10 bg-[#F5F5F7] px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#6E6E73] mb-1">
                    Emergency Phone
                  </label>
                  <input
                    type="text"
                    value={emergencyPhone}
                    onChange={(e) => setEmergencyPhone(e.target.value)}
                    placeholder="+94 77 ..."
                    className="w-full rounded-xl border border-black/10 bg-[#F5F5F7] px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div className="sm:col-span-2 pt-1">
                  <Button type="submit" size="lg" className="w-full sm:w-auto">
                    Create My Bowling Passport
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardContent className="py-12 text-center text-sm text-[#6E6E73]">
              No authorised player passports yet. Ask a bowler to share their Passport QR code.
            </CardContent>
          </Card>
        )
      ) : (
        <>
          {/* Critical Medical Red Flag Banner */}
          {workload.hasMedicalRedFlag && (
            <div className="rounded-2xl border-2 border-[#FF3B30] bg-[#FF3B30]/10 p-4 text-[#C92117] flex items-start gap-3">
              <AlertTriangle className="h-6 w-6 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold text-base">{t(language, 'stopBowlingWarning')}</div>
                <p className="text-xs mt-1">
                  Medical red-flag active. Coaches cannot dismiss this warning.
                </p>
              </div>
            </div>
          )}

          {/* Hero Bowler Summary Card */}
          <Card>
            <CardContent className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-[#16A34A]/10 px-2.5 py-0.5 text-xs font-semibold text-[#16A34A]">
                    {workload.ageGroup} • {calculateAge(activePassport.dateOfBirth)} yrs
                    {isUnder18(activePassport.dateOfBirth) ? ' (U18)' : ''}
                  </span>
                  <span className="text-xs text-[#6E6E73] font-mono">
                    {activePassport.passportCode}
                  </span>
                </div>
                <h2 className="mt-1.5 text-xl sm:text-2xl font-bold tracking-tight text-[#1D1D1F]">
                  {activePassport.fullName}
                </h2>
                <p className="text-sm text-[#6E6E73]">
                  {activePassport.bowlingStyle} • {activePassport.guidelinePackCode}
                </p>
              </div>

              <div className="flex items-center justify-between sm:flex-col sm:items-end gap-2">
                <ReadinessPill status={workload.readinessStatus} />
                <div className="text-xs font-medium text-[#6E6E73] text-right">
                  {workload.suggestedMaxAdditionalBallsToday !== null
                    ? `Max today: +${workload.suggestedMaxAdditionalBallsToday} balls`
                    : 'No cap set'}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Apple iOS Segmented Control */}
          <div className="grid grid-cols-3 rounded-2xl bg-black/[0.06] p-1 text-xs sm:text-sm font-semibold">
            {(
              [
                { id: 'overview', label: 'Overview' },
                { id: 'sessions', label: `Sessions (${playerSessions.length})` },
                { id: 'access', label: 'Coaches & QR' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`rounded-xl py-2.5 transition-all ${
                  activeTab === tab.id
                    ? 'bg-white text-[#1D1D1F] shadow-xs'
                    : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* TAB 1: OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-5 animate-ios-in">
              {/* 4 Clean KPI Tiles */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <Card>
                  <CardContent className="p-4">
                    <div className="text-xs font-medium text-[#6E6E73]">
                      {t(language, 'dailyBalls')}
                    </div>
                    <div className="mt-1 text-2xl sm:text-3xl font-bold tabular-nums text-[#1D1D1F]">
                      {workload.dailyBalls}
                    </div>
                    <div className="text-xs text-[#6E6E73]">
                      {ballsToOversDisplay(workload.dailyBalls)}
                    </div>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-4">
                    <div className="text-xs font-medium text-[#6E6E73]">7-Day Total</div>
                    <div className="mt-1 text-2xl sm:text-3xl font-bold tabular-nums text-[#1D1D1F]">
                      {workload.rolling7DayBalls}
                    </div>
                    <div className="text-xs text-[#6E6E73]">
                      {ballsToOversDisplay(workload.rolling7DayBalls)}
                    </div>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-4">
                    <div className="text-xs font-medium text-[#6E6E73]">
                      {t(language, 'bowlingDays')} (7d)
                    </div>
                    <div className="mt-1 text-2xl sm:text-3xl font-bold tabular-nums text-[#1D1D1F]">
                      {workload.rolling7DayBowlingDays}
                    </div>
                    <div className="text-xs text-[#6E6E73]">
                      {workload.consecutiveBowlingDays} consecutive
                    </div>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="p-4">
                    <div className="text-xs font-medium text-[#6E6E73]">Max Add’l Today</div>
                    <div className="mt-1 text-2xl sm:text-3xl font-bold tabular-nums text-[#16A34A]">
                      {workload.suggestedMaxAdditionalBallsToday !== null
                        ? workload.suggestedMaxAdditionalBallsToday
                        : '—'}
                    </div>
                    <div className="text-xs text-[#6E6E73]">
                      {workload.appliedRule
                        ? `Cap: ${workload.appliedRule.maxBallsPerDay}b`
                        : 'No cap'}
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* Concise Readiness Guidance */}
              <Card>
                <CardContent className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-[#1D1D1F]">Readiness Guidance</span>
                    <span className="text-xs text-[#6E6E73]">
                      {workload.acwrSufficientData
                        ? `ACWR: ${workload.acwrRatio} (monitoring only)`
                        : 'ACWR: Insufficient 21d history'}
                    </span>
                  </div>
                  <p className="text-sm text-[#1D1D1F]">{workload.suggestedNextAction}</p>
                  <p className="text-xs text-[#6E6E73]">{workload.readinessReasons[0]}</p>
                </CardContent>
              </Card>

              {/* 4-Week Workload Chart */}
              <Card>
                <CardHeader>
                  <CardTitle>4-Week Bowling Trend</CardTitle>
                </CardHeader>
                <CardContent className="h-52">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={workload.fourWeekHistory}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E5E5EA" />
                      <XAxis dataKey="weekLabel" tick={{ fontSize: 12 }} />
                      <YAxis tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Bar
                        dataKey="totalBalls"
                        name="Balls Bowled"
                        fill="#16A34A"
                        radius={[8, 8, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>

              {/* Active Alerts (if any) */}
              {playerAlerts.length > 0 && (
                <Card>
                  <CardHeader>
                    <CardTitle>Active Alerts</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2.5">
                    {playerAlerts.slice(0, 3).map((al) => (
                      <div
                        key={al.id}
                        className={`rounded-xl border p-3.5 text-sm ${
                          al.severity === 'critical'
                            ? 'border-[#FF3B30]/30 bg-[#FF3B30]/10 text-[#C92117]'
                            : 'border-[#FF9500]/30 bg-[#FF9500]/10 text-[#B25E00]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold">{al.title}</span>
                          {!al.acknowledgedAt && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                void acknowledgeAlert(al.id).then((res) =>
                                  setActionMsg(res.message)
                                );
                              }}
                            >
                              Acknowledge
                            </Button>
                          )}
                        </div>
                        <p className="mt-1 text-xs">{al.message}</p>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              )}
            </div>
          )}

          {/* TAB 2: SESSIONS */}
          {activeTab === 'sessions' && (
            <Card className="animate-ios-in">
              <CardHeader>
                <CardTitle>Combined Bowling Sessions</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {playerSessions.length === 0 ? (
                  <p className="py-6 text-center text-sm text-[#6E6E73]">
                    No sessions logged yet.
                  </p>
                ) : (
                  playerSessions.slice(0, 15).map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-black/[0.06] bg-[#F5F5F7]/60 p-3.5"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[#1D1D1F] truncate">
                          {s.organisationName ?? 'Self-logged'} •{' '}
                          <span className="capitalize">{s.sessionType.replace('_', ' ')}</span>
                        </div>
                        <div className="text-xs text-[#6E6E73] mt-0.5">
                          {formatDisplayDate(s.sessionDate)} • RPE {s.effortRating}/10
                        </div>
                      </div>
                      <div className="text-right shrink-0 space-y-1">
                        <div className="text-sm font-bold tabular-nums text-[#1D1D1F]">
                          {s.deliveries}b ({ballsToOversDisplay(s.deliveries)})
                        </div>
                        <div className="flex items-center justify-end gap-1.5">
                          {s.status === 'awaiting_coach_confirmation' &&
                          currentUser?.role === 'coach' ? (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => void confirmSession(s.id)}
                            >
                              Confirm
                            </Button>
                          ) : (
                            <SyncStatusBadge status={s.syncStatus} />
                          )}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          )}

          {/* TAB 3: COACHES & QR */}
          {activeTab === 'access' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 animate-ios-in">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <QrCode className="h-4 w-4 text-[#16A34A]" />
                    Coach Sharing QR
                  </CardTitle>
                </CardHeader>
                <CardContent className="flex items-center gap-4">
                  <div className="rounded-2xl border border-black/[0.06] bg-white p-2.5 shadow-xs">
                    <QRCodeSVG value={activePassport.qrToken} size={96} />
                  </div>
                  <div className="min-w-0 space-y-1">
                    <div className="text-sm font-semibold text-[#1D1D1F]">
                      Share with a Coach
                    </div>
                    <p className="text-xs text-[#6E6E73]">
                      Coaches scan this code to request access. You approve every request.
                    </p>
                    <div className="truncate font-mono text-xs font-semibold text-[#16A34A]">
                      {activePassport.qrToken}
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Building2 className="h-4 w-4 text-[#16A34A]" />
                    Approved Coaches &amp; Teams
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {linkedOrgs.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {linkedOrgs.map((org) => (
                        <span
                          key={org.id}
                          className="rounded-full bg-[#F5F5F7] px-3 py-1 text-xs font-medium text-[#1D1D1F]"
                        >
                          {org.name}
                        </span>
                      ))}
                    </div>
                  )}

                  {playerConsents.length === 0 ? (
                    <p className="text-xs text-[#6E6E73]">No approved coaches yet.</p>
                  ) : (
                    playerConsents.map((c) => (
                      <div
                        key={c.id}
                        className="flex items-center justify-between rounded-xl border border-black/[0.06] p-3"
                      >
                        <div>
                          <div className="text-sm font-semibold text-[#1D1D1F]">{c.coachName}</div>
                          <div className="text-xs text-[#6E6E73]">
                            {c.organisationName}
                            {c.approvedByParentAt ? ' • Parent Co-Approved' : ''}
                          </div>
                        </div>
                        {(currentUser?.role === 'bowler' || currentUser?.role === 'parent') && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              void revokeConsent(c.id);
                              setActionMsg(`Revoked access for ${c.coachName}.`);
                            }}
                          >
                            <ShieldOff className="h-3.5 w-3.5 text-[#FF3B30]" />
                            Revoke
                          </Button>
                        )}
                      </div>
                    ))
                  )}

                  {auditLogs.length > 0 && (
                    <div className="pt-2 border-t border-black/[0.06] flex items-center justify-between text-xs text-[#6E6E73]">
                      <span>
                        Last audit: {auditLogs[0].action.replace(/_/g, ' ')} (
                        {formatDisplayDate(auditLogs[0].createdAt)})
                      </span>
                      <ChevronRight className="h-3.5 w-3.5" />
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          )}
        </>
      )}
    </div>
  );
};
