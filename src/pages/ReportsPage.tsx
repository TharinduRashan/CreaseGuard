import React from 'react';
import { Bell, Check, FileBarChart2 } from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import { t } from '@/i18n/translations';
import { formatDisplayDate } from '@/lib/utils';
import { Card, CardContent, CardHeader, CardTitle, ReadinessPill } from '@/components/ui/Primitives';

export const ReportsPage: React.FC = () => {
  const {
    language,
    currentUser,
    authorizedPassports,
    notifications,
    actionAnalyses,
    alerts,
    getPlayerWorkload,
    markNotificationRead,
  } = useAppData();

  const myNotifications = notifications.filter(
    (n) => n.recipientProfileId === currentUser?.id
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">{t(language, 'navReports')}</h1>
        <p className="text-sm text-slate-600">
          {t(language, 'weeklySummaryTitle')} & event-based notification centre.
        </p>
      </div>

      {/* Weekly Summaries */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {authorizedPassports.map((p) => {
          const w = getPlayerWorkload(p.id);
          const playerAnalyses = actionAnalyses.filter((a) => a.playerId === p.id);
          const playerAlerts = alerts.filter((a) => a.playerId === p.id);
          if (!w) return null;
          return (
            <Card key={p.id}>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="flex items-center gap-2">
                  <FileBarChart2 className="h-4 w-4 text-cyan-600" />
                  {p.fullName} ({w.ageGroup})
                </CardTitle>
                <ReadinessPill status={w.readinessStatus} size="sm" />
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-3">
                  <div>
                    <div className="text-slate-500">{t(language, 'totalBallsBowled')} (7d)</div>
                    <div className="text-lg font-bold text-slate-900">{w.rolling7DayBalls}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">{t(language, 'bowlingDays')}</div>
                    <div className="text-lg font-bold text-slate-900">
                      {w.rolling7DayBowlingDays}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">{t(language, 'consecutiveDays')}</div>
                    <div className="text-lg font-bold text-slate-900">
                      {w.consecutiveBowlingDays}
                    </div>
                  </div>
                </div>

                <div>
                  <div className="font-semibold text-slate-800">Workload Warnings:</div>
                  <p className="text-slate-600 mt-0.5">
                    {playerAlerts.length > 0
                      ? playerAlerts.map((a) => a.title).join(' • ')
                      : 'No warnings this week.'}
                  </p>
                </div>

                <div>
                  <div className="font-semibold text-slate-800">Coach Observations:</div>
                  <p className="text-slate-600 mt-0.5">
                    {playerAnalyses[0]?.observations ?? 'No recent technique observations recorded.'}
                  </p>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Notification Centre */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-cyan-600" />
            Notification Centre (In-App + External Delivery Interface)
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {myNotifications.length === 0 ? (
            <p className="text-xs text-slate-500">No notifications for your account.</p>
          ) : (
            myNotifications.map((n) => (
              <div
                key={n.id}
                className={`flex items-start justify-between gap-3 rounded-lg border p-3 text-xs ${
                  n.readAt ? 'border-slate-100 bg-white' : 'border-cyan-200 bg-cyan-50/40'
                }`}
              >
                <div>
                  <div className="font-semibold text-slate-900">{n.title}</div>
                  <p className="text-slate-600 mt-0.5">{n.body}</p>
                  <div className="text-[10px] text-slate-400 mt-1">
                    {n.eventType} • {formatDisplayDate(n.createdAt)} {n.createdAt.slice(11, 16)}
                  </div>
                </div>
                {!n.readAt && (
                  <button
                    type="button"
                    onClick={() => markNotificationRead(n.id)}
                    className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Check className="h-3 w-3" />
                    Read
                  </button>
                )}
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
};
