import React, { useState } from 'react';
import { Building2, ShieldAlert, UserPlus, Users, X } from 'lucide-react';
import { useAppData } from '@/context/AppDataContext';
import { formatDisplayDate } from '@/lib/utils';
import { Button, Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Primitives';
import type { AgeGroup, Organisation } from '@/types/domain';

export const OrgAdminPage: React.FC = () => {
  const {
    organisations,
    squads,
    orgMembers,
    authorizedPassports,
    createOrganisation,
    createSquad,
    updateSquad,
    assignPlayerToSquad,
    removePlayerFromSquad,
    inviteOrgMember,
  } = useAppData();

  const [name, setName] = useState('');
  const [type, setType] = useState<Organisation['type']>('school');
  const [district, setDistrict] = useState('Colombo');

  // Squad form
  const [squadOrgId, setSquadOrgId] = useState(organisations[0]?.id ?? '');
  const [squadName, setSquadName] = useState('');
  const [squadAgeGroup, setSquadAgeGroup] = useState<AgeGroup>('U17');
  const squadSeason = '2026';

  // Edit squad
  const [editingSquadId, setEditingSquadId] = useState<string | null>(null);
  const [editSquadName, setEditSquadName] = useState('');
  const [editSquadAge, setEditSquadAge] = useState<AgeGroup>('U17');

  // Invite coach/staff
  const [inviteOrgId, setInviteOrgId] = useState(organisations[0]?.id ?? '');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'coach' | 'admin' | 'staff'>('coach');

  const [feedback, setFeedback] = useState<string | null>(null);

  const handleCreateOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await createOrganisation(name.trim(), type, district);
    setName('');
    setFeedback('Organisation created.');
  };

  const handleCreateSquad = async (e: React.FormEvent) => {
    e.preventDefault();
    const orgId = squadOrgId || organisations[0]?.id;
    if (!orgId || !squadName.trim()) return;
    const res = await createSquad({
      organisationId: orgId,
      name: squadName,
      ageGroup: squadAgeGroup,
      season: squadSeason,
    });
    setFeedback(res.message);
    if (res.ok) setSquadName('');
  };

  const handleInviteMember = async (e: React.FormEvent) => {
    e.preventDefault();
    const orgId = inviteOrgId || organisations[0]?.id;
    if (!orgId || !inviteEmail.trim()) return;
    const res = await inviteOrgMember({
      organisationId: orgId,
      email: inviteEmail,
      memberRole: inviteRole,
    });
    setFeedback(res.message);
    if (res.ok) setInviteEmail('');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1D1D1F]">
          Organisation Administration
        </h1>
        <p className="text-sm text-[#6E6E73]">
          Manage organisations, squads, authorised players, and coach memberships.
        </p>
      </div>

      {feedback && (
        <div className="rounded-2xl border border-[#16A34A]/25 bg-[#16A34A]/10 px-4 py-3 text-sm font-medium text-[#15803D]">
          {feedback}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Building2 className="h-4 w-4 text-[#16A34A]" />
              Registered Organisations ({organisations.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {organisations.map((o) => (
              <div
                key={o.id}
                className="flex items-center justify-between rounded-xl border border-black/[0.06] p-3"
              >
                <div>
                  <div className="font-semibold text-[#1D1D1F] text-sm">{o.name}</div>
                  <div className="text-[#6E6E73] capitalize">
                    {o.type} • {o.district ?? 'Sri Lanka'} • Tier: {o.subscriptionTier}
                  </div>
                </div>
                <span className="rounded-full bg-[#F5F5F7] px-2.5 py-1 font-medium text-[#1D1D1F]">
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
            <form onSubmit={handleCreateOrg} className="space-y-3 text-xs">
              <input
                type="text"
                required
                placeholder="Organisation Name (e.g. Trinity College Kandy)"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-black/10 bg-[#F5F5F7] px-3.5 py-2.5 text-sm"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={type}
                  onChange={(e) => setType(e.target.value as Organisation['type'])}
                  className="rounded-xl border border-black/10 bg-[#F5F5F7] px-3 py-2.5 text-sm"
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
                  className="rounded-xl border border-black/10 bg-[#F5F5F7] px-3 py-2.5 text-sm"
                />
              </div>
              <Button type="submit">Add Organisation</Button>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Invite Coach / Staff */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <UserPlus className="h-4 w-4 text-[#16A34A]" />
            Invite Coach or Staff to Organisation
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleInviteMember} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <select
              value={inviteOrgId || organisations[0]?.id || ''}
              onChange={(e) => setInviteOrgId(e.target.value)}
              className="rounded-xl border border-black/10 bg-[#F5F5F7] px-3 py-2.5 text-sm"
            >
              {organisations.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
            <input
              type="email"
              required
              placeholder="Registered user email"
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              className="rounded-xl border border-black/10 bg-[#F5F5F7] px-3.5 py-2.5 text-sm"
            />
            <select
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as 'coach' | 'admin' | 'staff')}
              className="rounded-xl border border-black/10 bg-[#F5F5F7] px-3 py-2.5 text-sm"
            >
              <option value="coach">Coach</option>
              <option value="admin">Organisation Admin</option>
              <option value="staff">Staff</option>
            </select>
            <Button type="submit">Invite Member</Button>
          </form>
        </CardContent>
      </Card>

      {/* Squad Management */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="h-4 w-4 text-[#16A34A]" />
            Squads ({squads.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <form onSubmit={handleCreateSquad} className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
            <select
              value={squadOrgId || organisations[0]?.id || ''}
              onChange={(e) => setSquadOrgId(e.target.value)}
              className="rounded-xl border border-black/10 bg-[#F5F5F7] px-3 py-2 text-sm"
            >
              {organisations.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              required
              placeholder="Squad Name (e.g. U17 Pace)"
              value={squadName}
              onChange={(e) => setSquadName(e.target.value)}
              className="sm:col-span-2 rounded-xl border border-black/10 bg-[#F5F5F7] px-3.5 py-2 text-sm"
            />
            <select
              value={squadAgeGroup}
              onChange={(e) => setSquadAgeGroup(e.target.value as AgeGroup)}
              className="rounded-xl border border-black/10 bg-[#F5F5F7] px-3 py-2 text-sm"
            >
              <option value="U13">U13</option>
              <option value="U15">U15</option>
              <option value="U17">U17</option>
              <option value="U19">U19</option>
              <option value="Senior">Senior</option>
            </select>
            <Button type="submit">Create Squad</Button>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {squads.map((sq) => (
              <div
                key={sq.id}
                className="rounded-2xl border border-black/[0.06] bg-[#F5F5F7]/60 p-4 space-y-3"
              >
                {editingSquadId === sq.id ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={editSquadName}
                      onChange={(e) => setEditSquadName(e.target.value)}
                      className="rounded-lg border border-black/15 bg-white px-2.5 py-1.5 text-sm"
                    />
                    <select
                      value={editSquadAge}
                      onChange={(e) => setEditSquadAge(e.target.value as AgeGroup)}
                      className="rounded-lg border border-black/15 bg-white px-2.5 py-1.5 text-sm"
                    >
                      <option value="U13">U13</option>
                      <option value="U15">U15</option>
                      <option value="U17">U17</option>
                      <option value="U19">U19</option>
                      <option value="Senior">Senior</option>
                    </select>
                    <Button
                      size="sm"
                      onClick={() => {
                        void updateSquad({
                          squadId: sq.id,
                          name: editSquadName,
                          ageGroup: editSquadAge,
                        }).then((r) => setFeedback(r.message));
                        setEditingSquadId(null);
                      }}
                    >
                      Save
                    </Button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="font-semibold text-[#1D1D1F]">{sq.name}</div>
                      <div className="text-xs text-[#6E6E73]">
                        {sq.ageGroup} • Season {sq.season} • {sq.playerIds.length} bowlers
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setEditingSquadId(sq.id);
                        setEditSquadName(sq.name);
                        setEditSquadAge(sq.ageGroup);
                      }}
                    >
                      Edit
                    </Button>
                  </div>
                )}

                {/* Assigned Players */}
                <div className="flex flex-wrap gap-1.5">
                  {sq.playerIds.map((pid) => {
                    const p = authorizedPassports.find((ap) => ap.id === pid);
                    return (
                      <span
                        key={pid}
                        className="inline-flex items-center gap-1 rounded-full bg-white border border-black/10 px-2.5 py-1 text-xs font-medium text-[#1D1D1F]"
                      >
                        {p?.fullName ?? pid.slice(0, 6)}
                        <button
                          type="button"
                          onClick={() => void removePlayerFromSquad(sq.id, pid)}
                          className="text-[#6E6E73] hover:text-[#FF3B30]"
                          aria-label="Remove player"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    );
                  })}
                </div>

                {/* Assign Authorised Bowler */}
                {authorizedPassports.length > 0 && (
                  <select
                    defaultValue=""
                    onChange={(e) => {
                      if (!e.target.value) return;
                      void assignPlayerToSquad(sq.id, e.target.value).then((r) =>
                        setFeedback(r.message)
                      );
                      e.target.value = '';
                    }}
                    className="w-full rounded-xl border border-black/10 bg-white px-3 py-2 text-xs font-medium text-[#1D1D1F]"
                  >
                    <option value="">+ Assign authorised bowler...</option>
                    {authorizedPassports
                      .filter((ap) => !sq.playerIds.includes(ap.id))
                      .map((ap) => (
                        <option key={ap.id} value={ap.id}>
                          {ap.fullName}
                        </option>
                      ))}
                  </select>
                )}
              </div>
            ))}
          </div>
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
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1D1D1F] flex items-center gap-2">
          <ShieldAlert className="h-6 w-6 text-[#16A34A]" />
          Platform Administration
        </h1>
        <p className="text-sm text-[#6E6E73]">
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
            <p className="text-xs text-[#6E6E73] mt-1">
              Source: {pack.source} • Effective: {formatDisplayDate(pack.effectiveDate)}
            </p>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-black/10 text-[#6E6E73] uppercase">
                <tr>
                  <th className="py-2 pr-4">Age Group</th>
                  <th className="py-2 pr-4">Max Overs / Spell</th>
                  <th className="py-2 pr-4">Max Overs / Day</th>
                  <th className="py-2 pr-4">Max Days / Week</th>
                  <th className="py-2">Rest Requirements</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.06]">
                {pack.rules.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2.5 pr-4 font-bold text-[#1D1D1F]">{r.ageGroup}</td>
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
                        className="w-16 rounded border border-black/15 px-2 py-1"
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
                        className="w-16 rounded border border-black/15 px-2 py-1"
                      />{' '}
                      ov ({r.maxBallsPerDay}b)
                    </td>
                    <td className="py-2.5 pr-4">{r.maxBowlingDaysPerWeek} days</td>
                    <td className="py-2.5 text-[#6E6E73]">{r.restRequirements}</td>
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
            <div key={log.id} className="rounded-xl border border-black/[0.06] p-2.5 text-[#1D1D1F]">
              <span className="font-semibold">{log.action}</span> • {log.entityType} ({log.entityId})
              • {formatDisplayDate(log.createdAt)} {log.createdAt.slice(11, 16)}
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
};
