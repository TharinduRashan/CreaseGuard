import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Users } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAppData } from '@/context/AppDataContext';
import { t } from '@/i18n/translations';
import { formatDisplayDate, toIsoDate } from '@/lib/utils';
import { Card, CardContent, CardHeader, CardTitle, ReadinessPill } from '@/components/ui/Primitives';
import type { AgeGroup, ReadinessStatus } from '@/types/domain';

export const SquadDashboardPage: React.FC = () => {
  const { language, authorizedPassports, sessions, alerts, getPlayerWorkload } = useAppData();
  const navigate = useNavigate();

  const [search, setSearch] = useState('');
  const [readinessFilter, setReadinessFilter] = useState<'all' | ReadinessStatus>('all');
  const [ageFilter, setAgeFilter] = useState<'all' | AgeGroup>('all');
  const [sortBy, setSortBy] = useState<'weeklyBalls' | 'name'>('weeklyBalls');

  const today = toIsoDate();

  const rows = useMemo(() => {
    return authorizedPassports
      .map((p) => {
        const workload = getPlayerWorkload(p.id);
        const playerSessions = sessions
          .filter((s) => s.playerId === p.id)
          .sort((a, b) => b.sessionDate.localeCompare(a.sessionDate));
        const activeWarnings = alerts.filter((a) => a.playerId === p.id && !a.acknowledgedAt);
        return {
          passport: p,
          workload,
          lastSessionDate: playerSessions[0]?.sessionDate ?? 'None',
          bowledToday: (workload?.dailyBalls ?? 0) > 0,
          activeWarnings,
        };
      })
      .filter((r) => r.workload !== null);
  }, [authorizedPassports, sessions, alerts, getPlayerWorkload]);

  const counts = useMemo(() => {
    let green = 0;
    let amber = 0;
    let red = 0;
    let bowledToday = 0;
    let criticalPain = 0;
    for (const r of rows) {
      if (r.workload?.readinessStatus === 'green') green += 1;
      if (r.workload?.readinessStatus === 'amber') amber += 1;
      if (r.workload?.readinessStatus === 'red') red += 1;
      if (r.bowledToday) bowledToday += 1;
      if (r.workload?.hasMedicalRedFlag) criticalPain += 1;
    }
    return { total: rows.length, green, amber, red, bowledToday, criticalPain };
  }, [rows]);

  const filtered = useMemo(() => {
    return rows
      .filter((r) => {
        if (search && !r.passport.fullName.toLowerCase().includes(search.toLowerCase())) {
          return false;
        }
        if (readinessFilter !== 'all' && r.workload?.readinessStatus !== readinessFilter) {
          return false;
        }
        if (ageFilter !== 'all' && r.workload?.ageGroup !== ageFilter) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'name') {
          return a.passport.fullName.localeCompare(b.passport.fullName);
        }
        return (b.workload?.rolling7DayBalls ?? 0) - (a.workload?.rolling7DayBalls ?? 0);
      });
  }, [rows, search, readinessFilter, ageFilter, sortBy]);

  const volumeChartData = rows.map((r) => ({
    name: r.passport.fullName.split(' ')[0],
    weeklyBalls: r.workload?.rolling7DayBalls ?? 0,
    dailyBalls: r.workload?.dailyBalls ?? 0,
  }));

  const readinessDistData = [
    { name: 'Green', value: counts.green, color: '#34C759' },
    { name: 'Amber', value: counts.amber, color: '#FF9500' },
    { name: 'Red', value: counts.red, color: '#FF3B30' },
  ].filter((d) => d.value > 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">{t(language, 'navSquad')}</h1>
        <p className="text-sm text-slate-600">
          Showing only bowlers with active, player/parent-approved consent ({formatDisplayDate(today)}).
        </p>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-slate-500">Total Bowlers</div>
            <div className="mt-1 text-2xl font-bold text-slate-900">{counts.total}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-emerald-700">Green</div>
            <div className="mt-1 text-2xl font-bold text-emerald-700">{counts.green}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-amber-700">Amber</div>
            <div className="mt-1 text-2xl font-bold text-amber-700">{counts.amber}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-red-700">Red</div>
            <div className="mt-1 text-2xl font-bold text-red-700">{counts.red}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-slate-500">Bowled Today</div>
            <div className="mt-1 text-2xl font-bold text-cyan-700">{counts.bowledToday}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-xs text-red-600">Pain Red Flags</div>
            <div className="mt-1 text-2xl font-bold text-red-600">{counts.criticalPain}</div>
          </CardContent>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Rolling 7-Day Bowling Volume (Combined Across Orgs)</CardTitle>
          </CardHeader>
          <CardContent className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={volumeChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="weeklyBalls" name="7d Balls" fill="#1D1D1F" radius={[8, 8, 0, 0]} />
                <Bar dataKey="dailyBalls" name="Today" fill="#16A34A" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Readiness Distribution</CardTitle>
          </CardHeader>
          <CardContent className="h-60 flex items-center justify-center">
            {readinessDistData.length === 0 ? (
              <p className="text-xs text-slate-500">No authorised bowlers.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={readinessDistData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={45}
                    outerRadius={75}
                    paddingAngle={4}
                  >
                    {readinessDistData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Squad Table */}
      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <CardTitle className="flex items-center gap-2">
            <Users className="h-4 w-4 text-cyan-600" />
            Authorised Squad Workload Table
          </CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              <input
                type="text"
                placeholder="Search bowler..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="rounded-lg border border-slate-300 pl-8 pr-3 py-1.5 text-xs"
              />
            </div>
            <select
              value={readinessFilter}
              onChange={(e) => setReadinessFilter(e.target.value as 'all' | ReadinessStatus)}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            >
              <option value="all">All Readiness</option>
              <option value="green">Green</option>
              <option value="amber">Amber</option>
              <option value="red">Red</option>
            </select>
            <select
              value={ageFilter}
              onChange={(e) => setAgeFilter(e.target.value as 'all' | AgeGroup)}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            >
              <option value="all">All Ages</option>
              <option value="U13">U13</option>
              <option value="U15">U15</option>
              <option value="U17">U17</option>
              <option value="U19">U19</option>
            </select>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'weeklyBalls' | 'name')}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            >
              <option value="weeklyBalls">Sort: Weekly Balls</option>
              <option value="name">Sort: Name</option>
            </select>
          </div>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500 uppercase">
              <tr>
                <th className="py-2 pr-4">Player</th>
                <th className="py-2 pr-4">Age Group</th>
                <th className="py-2 pr-4">Weekly Balls</th>
                <th className="py-2 pr-4">Bowling Days</th>
                <th className="py-2 pr-4">Last Session</th>
                <th className="py-2 pr-4">Readiness</th>
                <th className="py-2">Warnings</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((r) => (
                <tr
                  key={r.passport.id}
                  onClick={() => navigate(`/passport/${r.passport.id}`)}
                  className="cursor-pointer hover:bg-slate-50"
                >
                  <td className="py-3 pr-4 font-semibold text-slate-900">
                    {r.passport.fullName}
                  </td>
                  <td className="py-3 pr-4">{r.workload?.ageGroup}</td>
                  <td className="py-3 pr-4 font-semibold">
                    {r.workload?.rolling7DayBalls} balls
                  </td>
                  <td className="py-3 pr-4">{r.workload?.rolling7DayBowlingDays} / 7d</td>
                  <td className="py-3 pr-4 text-slate-600">
                    {r.lastSessionDate === 'None' ? 'None' : formatDisplayDate(r.lastSessionDate)}
                  </td>
                  <td className="py-3 pr-4">
                    <ReadinessPill status={r.workload?.readinessStatus ?? 'green'} size="sm" />
                  </td>
                  <td className="py-3 text-slate-600">
                    {r.activeWarnings.length > 0
                      ? `${r.activeWarnings.length} active`
                      : 'None'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
};
