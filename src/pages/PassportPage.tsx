import React, { useMemo, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  AlertTriangle,
  Building2,
  Check,
  QrCode,
  ShieldCheck,
  ShieldOff,
  UserCheck,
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

  const [selectedPlayerId, setSelectedPlayerId] = useState<string>('');
  const [qrInput, setQrInput] = useState('');
  const [qrOrgId, setQrOrgId] = useState(organisations[2]?.id ?? organisations[0]?.id ?? '');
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
    return (
      authorizedPassports.find((p) => p.id === selectedPlayerId) ?? authorizedPassports[0]
    );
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
      return accessRequests.filter(
        (r) => childIds.has(r.playerId) && r.status === 'pending_parent'
      );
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
    () =>
      activePassport
        ? alerts.filter((a) => a.playerId === activePassport.id)
        : [],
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
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{t(language, 'navPassport')}</h1>
          <p className="text-sm text-slate-600">{t(language, 'appTagline')}</p>
        </div>

        {authorizedPassports.length > 1 && (
          <select
            aria-label="Select Authorised Bowler"
            value={activePassport?.id ?? ''}
            onChange={(e) => setSelectedPlayerId(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800"
          >
            {authorizedPassports.map((p) => (
              <option key={p.id} value={p.id}>
                {p.fullName} ({p.passportCode})
              </option>
            ))}
          </select>
        )}
      </div>

      {actionMsg && (
        <div className="rounded-lg border border-cyan-200 bg-cyan-50 px-4 py-3 text-sm text-cyan-900">
          {actionMsg}
        </div>
      )}

      {/* Pending Access Requests (Player Approval or Parent Co-Approval) */}
      {playerRequests.length > 0 && (
        <Card className="border-amber-300 bg-amber-50/40">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-amber-900">
              <ShieldCheck className="h-5 w-5 text-amber-600" />
              {currentUser?.role === 'parent'
                ? 'Under-18 Parent Co-Approval Required'
                : 'Pending Coach Access Requests'}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {playerRequests.map((req) => (
              <div
                key={req.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-amber-200 bg-white p-3"
              >
                <div>
                  <div className="text-sm font-semibold text-slate-900">
                    {req.coachName} — {req.organisationName}
                  </div>
                  <div className="text-xs text-slate-600">
                    Requested: {req.requestedView ? 'View Workload' : ''}{' '}
                    {req.requestedLog ? '• Log Sessions' : ''}
                    {req.notes ? ` • "${req.notes}"` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      void respondToAccessRequest(
                        req.id,
                        currentUser?.role === 'parent' ? 'parent' : 'player',
                        true
                      ).then((res) => setActionMsg(res.message));
                    }}
                  >
                    <Check className="h-3.5 w-3.5" />
                    {currentUser?.role === 'parent' ? 'Co-Approve Access' : 'Approve'}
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
                    <X className="h-3.5 w-3.5" />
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
              <QrCode className="h-5 w-5 text-cyan-600" />
              Scan Player QR / Request Passport Access
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleQrSubmit} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <input
                type="text"
                required
                placeholder="Enter QR Token (e.g. QR-KAVINDU-PERERA-001)"
                value={qrInput}
                onChange={(e) => setQrInput(e.target.value)}
                className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <select
                value={qrOrgId}
                onChange={(e) => setQrOrgId(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {organisations.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
              <Button type="submit" variant="secondary">
                Request Access
              </Button>
            </form>
            {qrMessage && (
              <p className="mt-2 text-xs font-medium text-cyan-800">{qrMessage}</p>
            )}
          </CardContent>
        </Card>
      )}

      {!activePassport || !workload ? (
        mode === 'supabase' && currentUser?.role === 'bowler' ? (
          <Card>
            <CardHeader>
              <CardTitle>Create Your Player-Owned Bowling Passport</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreatePassport} className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Date of Birth</label>
                  <input
                    type="date"
                    required
                    value={dob}
                    onChange={(e) => setDob(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Guideline Pack</label>
                  <select
                    value={packCode}
                    onChange={(e) => setPackCode(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    {guidelinePacks.map((gp) => (
                      <option key={gp.code} value={gp.code}>
                        {gp.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Bowling Style</label>
                  <input
                    type="text"
                    required
                    value={bowlingStyle}
                    onChange={(e) => setBowlingStyle(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Bowling Arm</label>
                  <select
                    value={bowlingArm}
                    onChange={(e) => setBowlingArm(e.target.value as 'right' | 'left')}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  >
                    <option value="right">Right</option>
                    <option value="left">Left</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Batting Style</label>
                  <input
                    type="text"
                    value={battingStyle}
                    onChange={(e) => setBattingStyle(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Emergency Contact Name</label>
                  <input
                    type="text"
                    value={emergencyName}
                    onChange={(e) => setEmergencyName(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Emergency Contact Phone</label>
                  <input
                    type="text"
                    value={emergencyPhone}
                    onChange={(e) => setEmergencyPhone(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <Button type="submit">Create My Bowling Passport</Button>
                </div>
              </form>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardContent className="py-12 text-center text-sm text-slate-600">
              No authorised player passports available for your account yet. Request access by
              scanning a player’s Bowling Passport QR code.
            </CardContent>
          </Card>
        )
      ) : (
        <>
          {/* Critical Medical Red Flag Banner */}
          {workload.hasMedicalRedFlag && (
            <div className="rounded-xl border-2 border-red-500 bg-red-50 p-4 text-red-900 flex items-start gap-3">
              <AlertTriangle className="h-6 w-6 shrink-0 text-red-600 mt-0.5" />
              <div>
                <div className="font-bold text-base">{t(language, 'stopBowlingWarning')}</div>
                <p className="text-xs text-red-800 mt-1">
                  Critical lower-back pain alert active. Coaches cannot dismiss medical red-flag
                  warnings on behalf of the player.
                </p>
              </div>
            </div>
          )}

          {/* Top Passport Summary Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Identity & QR Card (Apple Health / White Mode Card) */}
            <Card className="lg:col-span-1 bg-white border-black/[0.06]">
              <CardContent className="space-y-4">
                <div className="flex items-start justify-between">
                  <div>
                    <span className="inline-block rounded-full bg-[#16A34A]/10 px-2.5 py-0.5 text-xs font-semibold text-[#16A34A]">
                      {workload.ageGroup} • {calculateAge(activePassport.dateOfBirth)} yrs
                      {isUnder18(activePassport.dateOfBirth) ? ' (U18 Protected)' : ''}
                    </span>
                    <h2 className="mt-2 text-xl font-bold tracking-tight text-[#1D1D1F]">
                      {activePassport.fullName}
                    </h2>
                    <p className="text-xs text-[#6E6E73]">
                      {activePassport.bowlingStyle} • {activePassport.battingStyle}
                    </p>
                  </div>
                  <ReadinessPill status={workload.readinessStatus} />
                </div>

                <div className="grid grid-cols-2 gap-2.5 rounded-2xl bg-[#F5F5F7] p-3.5 text-xs">
                  <div>
                    <div className="text-[#6E6E73]">Passport ID</div>
                    <div className="font-mono font-semibold text-[#1D1D1F]">
                      {activePassport.passportCode}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#6E6E73]">Guideline Pack</div>
                    <div className="font-semibold text-[#1D1D1F]">
                      {activePassport.guidelinePackCode}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#6E6E73]">Emergency Contact</div>
                    <div className="font-medium truncate text-[#1D1D1F]">
                      {activePassport.emergencyContactName ?? 'Not set'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#6E6E73]">Emergency Phone</div>
                    <div className="font-medium text-[#1D1D1F]">
                      {activePassport.emergencyContactPhone ?? '—'}
                    </div>
                  </div>
                </div>

                {/* Player-Owned QR Code */}
                <div className="flex items-center gap-4 rounded-2xl border border-black/[0.06] bg-[#F5F5F7]/70 p-3.5 text-[#1D1D1F]">
                  <div className="rounded-xl bg-white p-1.5 shadow-2xs">
                    <QRCodeSVG value={activePassport.qrToken} size={72} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#1D1D1F]">Coach Sharing QR</div>
                    <div className="text-[11px] text-[#6E6E73]">
                      Coaches scan to request access. Approval required.
                    </div>
                    <div className="mt-1 truncate font-mono text-[10px] font-semibold text-[#16A34A]">
                      {activePassport.qrToken}
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Workload & Readiness Metrics */}
            <Card className="lg:col-span-2">
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle>Combined Cross-Organisation Workload & Readiness</CardTitle>
                <ReadinessPill status={workload.readinessStatus} />
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="rounded-lg border border-slate-200 p-3">
                    <div className="text-xs text-slate-500">{t(language, 'dailyBalls')}</div>
                    <div className="mt-1 text-2xl font-bold text-slate-900">
                      {workload.dailyBalls}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {ballsToOversDisplay(workload.dailyBalls)}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-200 p-3">
                    <div className="text-xs text-slate-500">Rolling 7-Day</div>
                    <div className="mt-1 text-2xl font-bold text-slate-900">
                      {workload.rolling7DayBalls}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {ballsToOversDisplay(workload.rolling7DayBalls)}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-200 p-3">
                    <div className="text-xs text-slate-500">{t(language, 'bowlingDays')} (7d)</div>
                    <div className="mt-1 text-2xl font-bold text-slate-900">
                      {workload.rolling7DayBowlingDays}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {workload.consecutiveBowlingDays} consecutive
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-200 p-3">
                    <div className="text-xs text-slate-500">Max Add’l Today</div>
                    <div className="mt-1 text-2xl font-bold text-cyan-700">
                      {workload.suggestedMaxAdditionalBallsToday !== null
                        ? workload.suggestedMaxAdditionalBallsToday
                        : 'N/A'}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {workload.appliedRule
                        ? `Limit: ${workload.appliedRule.maxBallsPerDay} balls/day`
                        : 'No configured cap'}
                    </div>
                  </div>
                </div>

                {/* Readiness Reason & Next Action */}
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-1.5 text-xs">
                  <div className="font-semibold text-slate-900">Readiness Assessment:</div>
                  <ul className="list-disc pl-4 space-y-0.5 text-slate-700">
                    {workload.readinessReasons.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                  <div className="pt-1 font-medium text-cyan-900">
                    Suggested Next Action: {workload.suggestedNextAction}
                  </div>
                  <div className="pt-1 text-[11px] text-slate-500">
                    {workload.acwrSufficientData
                      ? `ACWR (4-wk monitoring ratio): ${workload.acwrRatio} — ${workload.acwrLimitationNote}`
                      : workload.acwrLimitationNote}
                  </div>
                </div>

                {/* 4-Week Workload Chart */}
                <div className="h-48 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={workload.fourWeekHistory}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="weekLabel" tick={{ fontSize: 12 }} />
                      <YAxis tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Bar dataKey="totalBalls" name="Balls Bowled" fill="#16A34A" radius={[8, 8, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Linked Organisations, Approved Coaches & Consent Controls */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-cyan-600" />
                  Linked Organisations & Approved Coaches
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  {linkedOrgs.map((org) => (
                    <span
                      key={org.id}
                      className="rounded-full border border-slate-200 bg-slate-100 px-3 py-1 text-xs font-medium text-slate-800"
                    >
                      {org.name} ({org.type})
                    </span>
                  ))}
                </div>

                <div className="space-y-2">
                  {playerConsents.map((c) => (
                    <div
                      key={c.id}
                      className="flex items-center justify-between rounded-lg border border-slate-200 p-3 text-xs"
                    >
                      <div>
                        <div className="font-semibold text-slate-900">{c.coachName}</div>
                        <div className="text-slate-500">
                          {c.organisationName} • {c.canView ? 'View' : ''}{' '}
                          {c.canLog ? '• Log' : ''}
                          {c.approvedByParentAt ? ' • Parent Co-Approved' : ''}
                        </div>
                      </div>
                      {(currentUser?.role === 'bowler' || currentUser?.role === 'parent') && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            revokeConsent(c.id);
                            setActionMsg(`Revoked access for ${c.coachName}.`);
                          }}
                        >
                          <ShieldOff className="h-3.5 w-3.5 text-red-600" />
                          Revoke
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* Recent Alerts */}
            <Card>
              <CardHeader>
                <CardTitle>Recent Alerts & Consent Audit</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {playerAlerts.length === 0 ? (
                  <p className="text-xs text-slate-500">No active alerts for this bowler.</p>
                ) : (
                  playerAlerts.slice(0, 4).map((al) => (
                    <div
                      key={al.id}
                      className={`rounded-lg border p-3 text-xs ${
                        al.severity === 'critical'
                          ? 'border-red-200 bg-red-50 text-red-900'
                          : 'border-amber-200 bg-amber-50 text-amber-900'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold">{al.title}</span>
                        {!al.acknowledgedAt && (
                          <button
                            type="button"
                            onClick={() => {
                              void acknowledgeAlert(al.id).then((res) =>
                                setActionMsg(res.message)
                              );
                            }}
                            className="rounded bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-800 border border-slate-300"
                          >
                            Acknowledge
                          </button>
                        )}
                      </div>
                      <p className="mt-1">{al.message}</p>
                    </div>
                  ))
                )}

                <div className="pt-2 border-t border-slate-100">
                  <div className="text-xs font-semibold text-slate-700 mb-1.5">
                    Recent Consent & Audit History
                  </div>
                  {auditLogs.slice(0, 3).map((log) => (
                    <div key={log.id} className="text-[11px] text-slate-500 py-0.5">
                      • {log.action.replace(/_/g, ' ')} by {log.actorName ?? 'System'} (
                      {formatDisplayDate(log.createdAt)})
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Recent Bowling Sessions across ALL approved organisations */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <UserCheck className="h-4 w-4 text-cyan-600" />
                Recent Bowling Sessions (Combined Across Organisations)
              </CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-slate-500 uppercase">
                  <tr>
                    <th className="py-2 pr-4">Date</th>
                    <th className="py-2 pr-4">Organisation</th>
                    <th className="py-2 pr-4">Type</th>
                    <th className="py-2 pr-4">Deliveries</th>
                    <th className="py-2 pr-4">Effort</th>
                    <th className="py-2 pr-4">Status</th>
                    <th className="py-2">Sync</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {playerSessions.slice(0, 10).map((s) => (
                    <tr key={s.id}>
                      <td className="py-2.5 pr-4 font-medium text-slate-900">
                        {formatDisplayDate(s.sessionDate)}
                      </td>
                      <td className="py-2.5 pr-4 text-slate-700">{s.organisationName}</td>
                      <td className="py-2.5 pr-4 capitalize text-slate-600">
                        {s.sessionType.replace('_', ' ')}
                      </td>
                      <td className="py-2.5 pr-4 font-semibold text-slate-900">
                        {s.deliveries} balls ({ballsToOversDisplay(s.deliveries)})
                      </td>
                      <td className="py-2.5 pr-4 text-slate-600">{s.effortRating}/10</td>
                      <td className="py-2.5 pr-4">
                        {s.status === 'awaiting_coach_confirmation' &&
                        currentUser?.role === 'coach' ? (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => confirmSession(s.id)}
                          >
                            Confirm
                          </Button>
                        ) : (
                          <span className="capitalize text-slate-600">
                            {s.status.replace(/_/g, ' ')}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5">
                        <SyncStatusBadge status={s.syncStatus} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
};
