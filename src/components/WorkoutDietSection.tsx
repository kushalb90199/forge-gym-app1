import { useMemo, useState } from 'react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { CheckCircle2, Dumbbell, Edit3, Loader2, UtensilsCrossed, Users, X } from 'lucide-react';
import {
  clipStr,
  db,
  formatShortDate,
  getAvatarInitials,
  getDaysLeft,
  getMembershipHealth,
  isSafeAvatarUrl,
} from '../firebase';
import type { ClientWorkoutDiet, UserProfile } from '../firebase';
import { ScrollReveal, TiltCard } from './MotionFX';

interface WorkoutDietSectionProps {
  coach: UserProfile;
  clients: UserProfile[];
  clientPlans: ClientWorkoutDiet[];
  loading: boolean;
  showToast: (msg: string, type?: 'success' | 'error') => void;
}

export function WorkoutDietSection({
  coach,
  clients,
  clientPlans,
  loading,
  showToast,
}: WorkoutDietSectionProps) {
  const [editingClient, setEditingClient] = useState<UserProfile | null>(null);
  const [workoutDraft, setWorkoutDraft] = useState('');
  const [dietDraft, setDietDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const planMap = useMemo(() => {
    const map = new Map<string, ClientWorkoutDiet>();
    for (const p of clientPlans) {
      map.set(p.clientId, p);
    }
    return map;
  }, [clientPlans]);

  const openEditor = (client: UserProfile) => {
    const existing = planMap.get(client.uid);
    setEditingClient(client);
    setWorkoutDraft(existing?.workout || '');
    setDietDraft(existing?.diet || '');
    setFormError('');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingClient) return;
    setFormError('');

    const cleanWorkout = clipStr(workoutDraft, 4000);
    const cleanDiet = clipStr(dietDraft, 4000);

    if (!cleanWorkout && !cleanDiet) {
      setFormError('Please enter a workout plan or diet plan before saving.');
      return;
    }

    setSaving(true);
    try {
      await setDoc(doc(db, 'clientPlans', editingClient.uid), {
        clientId: editingClient.uid,
        clientName: clipStr(editingClient.name || editingClient.displayName, 80),
        coachId: coach.uid,
        coachName: clipStr(coach.name || coach.displayName, 80),
        workout: cleanWorkout,
        diet: cleanDiet,
        updatedAt: serverTimestamp(),
      });
      setEditingClient(null);
      showToast(
        `Saved workout & diet plan for ${editingClient.name || editingClient.displayName}.`,
        'success',
      );
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save plan.');
    } finally {
      setSaving(false);
    }
  };

  const assignedPlansCount = clients.filter(c => {
    const p = planMap.get(c.uid);
    return Boolean(p && (p.workout.trim() || p.diet.trim()));
  }).length;

  return (
    <div className="space-y-6">
      <div>
        <p className="text-[11px] font-bold tracking-[0.22em] text-zinc-500 uppercase">Coach Coaching</p>
        <h1 className="font-display text-4xl sm:text-5xl tracking-wide leading-none mt-1">
          WORKOUT &amp; <span className="text-[#C6FF3E]">DIET</span>
        </h1>
        <p className="text-sm text-zinc-500 mt-2">
          Showing only clients assigned to you. Assign personalized workout routines and nutrition plans.
        </p>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <TiltCard className="bg-[#141416] border border-white/[0.07] rounded-3xl p-5">
          <p className="text-xs font-bold text-zinc-500 uppercase tracking-wider">My Clients</p>
          <p className="font-display text-4xl mt-2">{clients.length}</p>
        </TiltCard>
        <TiltCard className="bg-[#141416] border border-white/[0.07] rounded-3xl p-5">
          <p className="text-xs font-bold text-zinc-500 uppercase tracking-wider">Plans Assigned</p>
          <p className="font-display text-4xl mt-2 text-[#C6FF3E]">{assignedPlansCount}</p>
        </TiltCard>
        <TiltCard className="bg-[#141416] border border-white/[0.07] rounded-3xl p-5">
          <p className="text-xs font-bold text-zinc-500 uppercase tracking-wider">Pending Plans</p>
          <p className="font-display text-4xl mt-2 text-orange-400">
            {Math.max(0, clients.length - assignedPlansCount)}
          </p>
        </TiltCard>
      </div>

      {loading ? (
        <div className="bg-[#141416] border border-white/[0.07] rounded-3xl p-12 flex flex-col items-center justify-center gap-3 text-zinc-500">
          <Loader2 className="w-6 h-6 animate-spin text-[#C6FF3E]" />
          <p className="text-xs font-semibold">Loading your assigned clients...</p>
        </div>
      ) : clients.length === 0 ? (
        <div className="bg-[#141416] border border-dashed border-white/[0.12] rounded-3xl p-12 text-center">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-white/[0.05] grid place-items-center text-zinc-500">
            <Users className="w-6 h-6" />
          </div>
          <p className="font-bold text-sm mt-3">No clients assigned to you yet</p>
          <p className="text-xs text-zinc-500 mt-1 max-w-sm mx-auto">
            Ask the Owner or Manager to assign clients to {coach.name || coach.displayName} in the Clients section.
          </p>
        </div>
      ) : (
        <ScrollReveal>
          <div className="grid md:grid-cols-2 gap-4">
            {clients.map(client => {
              const plan = planMap.get(client.uid);
              const health = getMembershipHealth(client.planExpiryDate);
              const daysLeft = getDaysLeft(client.planExpiryDate);

              return (
                <div
                  key={client.uid}
                  className="bg-[#141416] border border-white/[0.07] rounded-3xl p-5 flex flex-col gap-4"
                >
                  <div className="flex items-center gap-3">
                    {isSafeAvatarUrl(client.photoDataUrl) ? (
                      <img
                        src={client.photoDataUrl}
                        alt={client.displayName}
                        className="w-11 h-11 rounded-full object-cover border border-white/[0.1] shrink-0"
                      />
                    ) : (
                      <div className="w-11 h-11 rounded-full bg-[#C6FF3E] text-black font-extrabold text-xs grid place-items-center shrink-0">
                        {getAvatarInitials(client.name || client.displayName)}
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-sm truncate">{client.name || client.displayName}</p>
                      <p className="text-xs text-zinc-500 truncate">
                        {client.plan || 'No plan'}
                        {client.planExpiryDate ? ` · Exp ${formatShortDate(client.planExpiryDate)}` : ''}
                        {daysLeft !== null && (
                          <span
                            className={`ml-1.5 font-bold ${
                              health === 'expired'
                                ? 'text-red-400'
                                : health === 'expiring'
                                  ? 'text-orange-400'
                                  : 'text-emerald-400'
                            }`}
                          >
                            ({daysLeft < 0 ? 'Expired' : `${daysLeft}d left`})
                          </span>
                        )}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => openEditor(client)}
                      className="px-3.5 py-2 rounded-xl bg-[#C6FF3E] text-black text-xs font-extrabold hover:bg-[#D4FF6B] flex items-center gap-1.5 shrink-0"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      {plan ? 'Edit Plan' : 'Assign'}
                    </button>
                  </div>

                  <div className="grid gap-3">
                    <div className="rounded-2xl bg-white/[0.03] border border-white/[0.06] p-3.5">
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#C6FF3E] flex items-center gap-1.5">
                        <Dumbbell className="w-3.5 h-3.5" /> Workout Plan
                      </p>
                      <p className="text-xs text-zinc-300 mt-1.5 whitespace-pre-wrap line-clamp-4">
                        {plan?.workout || 'Not assigned yet.'}
                      </p>
                    </div>
                    <div className="rounded-2xl bg-white/[0.03] border border-white/[0.06] p-3.5">
                      <p className="text-[10px] font-extrabold uppercase tracking-wider text-sky-300 flex items-center gap-1.5">
                        <UtensilsCrossed className="w-3.5 h-3.5" /> Diet Plan
                      </p>
                      <p className="text-xs text-zinc-300 mt-1.5 whitespace-pre-wrap line-clamp-4">
                        {plan?.diet || 'Not assigned yet.'}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </ScrollReveal>
      )}

      {/* Editor Modal */}
      {editingClient && (
        <div className="forge-modal-backdrop fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#161618] border border-white/[0.1] rounded-3xl w-full max-w-lg p-6 relative max-h-[90vh] overflow-y-auto">
            <button
              type="button"
              onClick={() => setEditingClient(null)}
              aria-label="Close modal"
              className="w-9 h-9 rounded-xl border border-white/[0.1] bg-white/[0.04] hover:bg-white/[0.1] grid place-items-center absolute top-4 right-4"
            >
              <X className="w-4 h-4" />
            </button>

            <p className="text-[11px] font-bold tracking-[0.2em] text-[#C6FF3E] uppercase">
              Workout &amp; Diet Assignment
            </p>
            <h2 className="font-display text-3xl tracking-wide mt-1">
              {(editingClient.name || editingClient.displayName).toUpperCase()}
            </h2>

            <form onSubmit={handleSave} className="mt-5 space-y-4">
              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                  <Dumbbell className="w-3.5 h-3.5 text-[#C6FF3E]" /> Workout Plan
                </label>
                <textarea
                  rows={5}
                  maxLength={4000}
                  value={workoutDraft}
                  onChange={e => setWorkoutDraft(e.target.value)}
                  placeholder={'Mon: Push (Bench Press 4x8, OHP 3x10, Triceps 3x12)\nTue: Pull (Deadlift 4x5, Rows 4x10)\nWed: Rest / Mobility...'}
                  className="mt-1.5 w-full rounded-xl bg-white/[0.05] border border-white/[0.1] px-3.5 py-2.5 text-sm resize-y focus:border-[#C6FF3E]/60"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                  <UtensilsCrossed className="w-3.5 h-3.5 text-sky-300" /> Diet Plan
                </label>
                <textarea
                  rows={5}
                  maxLength={4000}
                  value={dietDraft}
                  onChange={e => setDietDraft(e.target.value)}
                  placeholder={'Breakfast: 4 eggs / paneer + oats\nLunch: Chicken/dal, brown rice, salad\nDinner: Grilled protein + veggies...'}
                  className="mt-1.5 w-full rounded-xl bg-white/[0.05] border border-white/[0.1] px-3.5 py-2.5 text-sm resize-y focus:border-[#C6FF3E]/60"
                />
              </div>

              {formError && (
                <div className="rounded-xl border border-red-400/30 bg-red-400/10 px-3.5 py-2.5 text-xs font-semibold text-red-300">
                  {formError}
                </div>
              )}

              <div className="pt-2 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setEditingClient(null)}
                  className="px-4 py-2.5 rounded-xl border border-white/[0.1] text-xs font-bold hover:bg-white/[0.06]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 rounded-xl bg-[#C6FF3E] text-black text-xs font-extrabold hover:bg-[#D4FF6B] disabled:opacity-60 flex items-center gap-2"
                >
                  {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                  Save Plan
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
