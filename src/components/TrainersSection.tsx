import { useMemo, useState } from 'react';
import {
  CalendarDays,
  Dumbbell,
  Loader2,
  Mail,
  Phone,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { getAvatarInitials, isSafeAvatarUrl } from '../firebase';
import type { GymClassRecord, UserProfile } from '../firebase';
import { ScrollReveal, TiltCard } from './MotionFX';

interface TrainersSectionProps {
  users: UserProfile[];
  classes: GymClassRecord[];
  loading: boolean;
  canManageStaff: boolean;
  onGoToStaff: () => void;
  onViewCoachClasses: (coachId: string) => void;
}

export function TrainersSection({
  users,
  classes,
  loading,
  canManageStaff,
  onGoToStaff,
  onViewCoachClasses,
}: TrainersSectionProps) {
  const [selected, setSelected] = useState<UserProfile | null>(null);

  const coaches = useMemo(() => users.filter(u => u.role === 'coach'), [users]);
  const clients = useMemo(() => users.filter(u => u.role === 'client'), [users]);

  const coachStats = useMemo(() => {
    const map = new Map<string, { clients: number; classes: number }>();
    for (const c of coaches) {
      map.set(c.uid, {
        clients: clients.filter(cl => cl.assignedCoachId === c.uid).length,
        classes: classes.filter(cls => cls.coachId === c.uid).length,
      });
    }
    return map;
  }, [coaches, clients, classes]);

  const activeSelected = selected
    ? coaches.find(c => c.uid === selected.uid) || null
    : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold tracking-[0.22em] text-zinc-500 uppercase">
            Real Coaching Roster
          </p>
          <h1 className="font-display text-4xl sm:text-5xl tracking-wide leading-none mt-1">
            OUR <span className="text-[#C6FF3E]">TRAINERS</span>
          </h1>
          <p className="text-sm text-zinc-500 mt-2">
            {coaches.length} real {coaches.length === 1 ? 'coach' : 'coaches'} synced live from Staff Management.
          </p>
        </div>

        {canManageStaff && (
          <button
            type="button"
            onClick={onGoToStaff}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#C6FF3E] text-black text-xs font-extrabold hover:bg-[#D4FF6B] transition"
          >
            <Users className="w-4 h-4" /> Manage Staff
          </button>
        )}
      </div>

      {loading ? (
        <div className="bg-[#141416] border border-white/[0.07] rounded-3xl p-12 flex flex-col items-center justify-center gap-3 text-zinc-500">
          <Loader2 className="w-6 h-6 animate-spin text-[#C6FF3E]" />
          <p className="text-xs font-semibold">Loading coaches...</p>
        </div>
      ) : coaches.length === 0 ? (
        <div className="bg-[#141416] border border-dashed border-white/[0.12] rounded-3xl p-12 text-center">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-white/[0.05] grid place-items-center text-zinc-500">
            <Dumbbell className="w-6 h-6" />
          </div>
          <p className="font-bold text-sm mt-3">No coaches added yet</p>
          <p className="text-xs text-zinc-500 mt-1 max-w-sm mx-auto">
            {canManageStaff
              ? 'Add real coaches from Staff Management and upload their photo, specialization, and bio.'
              : 'Coaches added by the Owner or Admin will appear here.'}
          </p>
        </div>
      ) : (
        <ScrollReveal>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {coaches.map(coach => {
              const st = coachStats.get(coach.uid) || { clients: 0, classes: 0 };
              const isActive = (coach.status || 'active') === 'active';
              const hasPhoto = isSafeAvatarUrl(coach.photoDataUrl);
              const name = coach.name || coach.displayName;

              return (
                <TiltCard
                  key={coach.uid}
                  className="bg-[#141416] border border-white/[0.07] rounded-3xl overflow-hidden flex flex-col"
                >
                  <div className="h-52 relative bg-white/[0.03] grid place-items-center overflow-hidden">
                    {hasPhoto ? (
                      <img
                        src={coach.photoDataUrl}
                        alt={name}
                        className="w-full h-full object-cover object-center"
                      />
                    ) : (
                      <div className="w-24 h-24 rounded-3xl bg-[#C6FF3E] text-black font-display text-4xl grid place-items-center">
                        {getAvatarInitials(name)}
                      </div>
                    )}
                    <span
                      className={`absolute top-3 right-3 px-2.5 py-1 rounded-full border text-[10px] font-extrabold ${
                        isActive
                          ? 'bg-emerald-500/90 text-white border-emerald-400'
                          : 'bg-red-500/90 text-white border-red-400'
                      }`}
                    >
                      {isActive ? 'Active' : 'Inactive'}
                    </span>
                  </div>

                  <div className="p-5 flex flex-col flex-1 gap-3">
                    <div>
                      <h2 className="font-display text-2xl tracking-wide truncate">{name.toUpperCase()}</h2>
                      <p className="text-xs font-bold text-[#C6FF3E] mt-0.5 truncate">
                        {coach.specialization || 'Fitness Coach'}
                      </p>
                      {coach.bio && (
                        <p className="text-xs text-zinc-400 mt-2 line-clamp-2">{coach.bio}</p>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-white/[0.06]">
                      <div className="rounded-xl bg-white/[0.03] border border-white/[0.06] px-3 py-2">
                        <p className="text-[10px] font-bold uppercase text-zinc-500">Clients</p>
                        <p className="font-display text-xl mt-0.5">{st.clients}</p>
                      </div>
                      <div className="rounded-xl bg-white/[0.03] border border-white/[0.06] px-3 py-2">
                        <p className="text-[10px] font-bold uppercase text-zinc-500">Classes</p>
                        <p className="font-display text-xl mt-0.5">{st.classes}</p>
                      </div>
                    </div>

                    <div className="flex gap-2 mt-auto pt-1">
                      <button
                        type="button"
                        onClick={() => setSelected(coach)}
                        className="flex-1 py-2.5 rounded-xl border border-white/[0.1] bg-white/[0.04] hover:bg-white/[0.1] text-xs font-bold"
                      >
                        View Profile
                      </button>
                      <button
                        type="button"
                        onClick={() => onViewCoachClasses(coach.uid)}
                        className="flex-1 py-2.5 rounded-xl bg-[#C6FF3E] text-black text-xs font-extrabold hover:bg-[#D4FF6B] flex items-center justify-center gap-1.5"
                      >
                        <CalendarDays className="w-3.5 h-3.5" /> Classes
                      </button>
                    </div>
                  </div>
                </TiltCard>
              );
            })}
          </div>
        </ScrollReveal>
      )}

      {/* Fixed-photo Trainer Detail Modal */}
      {activeSelected && (
        <div className="forge-modal-backdrop fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#161618] border border-white/[0.1] rounded-3xl w-full max-w-md overflow-hidden relative">
            <button
              type="button"
              onClick={() => setSelected(null)}
              aria-label="Close modal"
              className="w-9 h-9 rounded-xl bg-black/60 border border-white/15 text-white hover:bg-black grid place-items-center absolute top-4 right-4 z-10"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="h-56 bg-white/[0.03] grid place-items-center overflow-hidden">
              {isSafeAvatarUrl(activeSelected.photoDataUrl) ? (
                <img
                  src={activeSelected.photoDataUrl}
                  alt={activeSelected.name || activeSelected.displayName}
                  className="w-full h-full object-cover object-center"
                />
              ) : (
                <div className="w-24 h-24 rounded-3xl bg-[#C6FF3E] text-black font-display text-4xl grid place-items-center">
                  {getAvatarInitials(activeSelected.name || activeSelected.displayName)}
                </div>
              )}
            </div>

            <div className="p-6 space-y-4">
              <div>
                <h2 className="font-display text-3xl tracking-wide">
                  {(activeSelected.name || activeSelected.displayName).toUpperCase()}
                </h2>
                <p className="text-xs font-bold text-[#C6FF3E] mt-0.5">
                  {activeSelected.specialization || 'Fitness Coach'}
                </p>
              </div>

              {activeSelected.bio && (
                <p className="text-sm text-zinc-300 leading-relaxed">{activeSelected.bio}</p>
              )}

              <div className="space-y-2 text-xs text-zinc-400 pt-2 border-t border-white/[0.07]">
                <p className="flex items-center gap-2">
                  <Mail className="w-3.5 h-3.5 text-[#C6FF3E]" /> {activeSelected.email}
                </p>
                <p className="flex items-center gap-2">
                  <Phone className="w-3.5 h-3.5 text-[#C6FF3E]" /> {activeSelected.phone || 'Not provided'}
                </p>
                <p className="flex items-center gap-2">
                  <UserCheck className="w-3.5 h-3.5 text-[#C6FF3E]" />{' '}
                  {coachStats.get(activeSelected.uid)?.clients || 0} assigned clients ·{' '}
                  {coachStats.get(activeSelected.uid)?.classes || 0} classes
                </p>
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    const id = activeSelected.uid;
                    setSelected(null);
                    onViewCoachClasses(id);
                  }}
                  className="flex-1 py-2.5 rounded-xl bg-[#C6FF3E] text-black text-xs font-extrabold hover:bg-[#D4FF6B]"
                >
                  View Classes
                </button>
                {canManageStaff && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelected(null);
                      onGoToStaff();
                    }}
                    className="flex-1 py-2.5 rounded-xl border border-white/[0.1] bg-white/[0.04] hover:bg-white/[0.1] text-xs font-bold"
                  >
                    Edit in Staff
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
