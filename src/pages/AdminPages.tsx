import React, { useState } from 'react';
import { Building2, ShieldAlert } from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import { formatDisplayDate } from '@/lib/utils';
import { Button, Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Primitives';
import type { Organisation } from '@/types/domain';

export const OrgAdminPage: React.FC = () => {
  const { organisations, squads, orgMembers, authorizedPassports, createOrganisation } =
    useAppData();
  const [name, setName] = useState('');
  const [type, setType] = useState<Organisation['type']>('school');
  const [district, setDistrict] = useState('Colombo');

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    createOrganisation(name.trim(), type, district);
    setName('');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Organisation Administration</h1>
        <p className="text-sm text-slate-600">
          Manage schools, academies, clubs, coaches, squads, and authorised squad statistics.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Building2 className="h-4 w-4 text-cyan-600" />
              Registered Organisations ({organisations.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {organisations.map((o) => (
              <div
                key={o.id}
                className="flex items-center justify-between rounded-lg border border-slate-200 p-3"
              >
                <div>
                  <div className="font-semibold text-slate-900">{o.name}</div>
                  <div className="text-slate-500 capitalize">
                    {o.type} • {o.district ?? 'Sri Lanka'} • Tier: {o.subscriptionTier}
                  </div>
                </div>
                <span className="rounded bg-slate-100 px-2 py-0.5 font-medium text-slate-700">
                  {orgMembers.filter((m) => m.organisationId === o.id).length} staff
                </span>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Create New Organisation</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreate} className="space-y-3 text-xs">
              <input
                type="text"
                required
                placeholder="Organisation Name (e.g. Trinity College Kandy)"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={type}
                  onChange={(e) => setType(e.target.value as Organisation['type'])}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="school">School</option>
                  <option value="academy">Academy</option>
                  <option value="club">Club</option>
                  <option value="district">District</option>
                </select>
                <input
                  type="text"
                  placeholder="District"
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <Button type="submit">Add Organisation</Button>
            </form>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>
            Squads ({squads.length}) • Authorised Bowlers ({authorizedPassports.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          {squads.map((sq) => (
            <div key={sq.id} className="rounded-lg border border-slate-200 p-3">
              <div className="font-semibold text-slate-900">{sq.name}</div>
              <div className="text-slate-500">
                {sq.ageGroup} • Season {sq.season} • {sq.playerIds.length} bowlers
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
};

export const PlatformAdminPage: React.FC = () => {
  const { guidelinePacks, allProfiles, auditLogs, updateGuidelinePackRule } = useAppData();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
          <ShieldAlert className="h-6 w-6 text-cyan-600" />
          Platform Administration
        </h1>
        <p className="text-sm text-slate-600">
          Configure age-group guideline packs (ECB, Cricket Australia, future SLC/SLSCA) and
          review platform audit logs.
        </p>
      </div>

      {guidelinePacks.map((pack) => (
        <Card key={pack.id}>
          <CardHeader>
            <CardTitle>
              {pack.name} ({pack.code} v{pack.version})
            </CardTitle>
            <p className="text-xs text-slate-500 mt-1">
              Source: {pack.source} • Effective: {formatDisplayDate(pack.effectiveDate)}
            </p>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500 uppercase">
                <tr>
                  <th className="py-2 pr-4">Age Group</th>
                  <th className="py-2 pr-4">Max Overs / Spell</th>
                  <th className="py-2 pr-4">Max Overs / Day</th>
                  <th className="py-2 pr-4">Max Days / Week</th>
                  <th className="py-2">Rest Requirements</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pack.rules.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2.5 pr-4 font-bold text-slate-900">{r.ageGroup}</td>
                    <td className="py-2.5 pr-4">
                      <input
                        type="number"
                        min={1}
                        max={20}
                        value={r.maxOversPerSpell}
                        onChange={(e) =>
                          updateGuidelinePackRule(pack.id, r.id, {
                            maxOversPerSpell: Number(e.target.value),
                          })
                        }
                        className="w-16 rounded border border-slate-300 px-2 py-1"
                      />{' '}
                      ov
                    </td>
                    <td className="py-2.5 pr-4">
                      <input
                        type="number"
                        min={1}
                        max={40}
                        value={r.maxOversPerDay}
                        onChange={(e) =>
                          updateGuidelinePackRule(pack.id, r.id, {
                            maxOversPerDay: Number(e.target.value),
                          })
                        }
                        className="w-16 rounded border border-slate-300 px-2 py-1"
                      />{' '}
                      ov ({r.maxBallsPerDay}b)
                    </td>
                    <td className="py-2.5 pr-4">{r.maxBowlingDaysPerWeek} days</td>
                    <td className="py-2.5 text-slate-600">{r.restRequirements}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      ))}

      <Card>
        <CardHeader>
          <CardTitle>
            Platform Activity ({allProfiles.length} users • {auditLogs.length} audit entries)
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-1.5 text-xs">
          {auditLogs.slice(0, 10).map((log) => (
            <div key={log.id} className="rounded border border-slate-100 p-2 text-slate-700">
              <span className="font-semibold">{log.action}</span> • {log.entityType} ({log.entityId})
              • {formatDisplayDate(log.createdAt)} {log.createdAt.slice(11, 16)}
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
};
