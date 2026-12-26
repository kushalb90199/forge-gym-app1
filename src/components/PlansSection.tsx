import { useState } from 'react';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { CheckCircle2, Edit3, IndianRupee, Layers, Loader2, Plus, Trash2, X } from 'lucide-react';
import { clipStr, db, makeRecordId } from '../firebase';
import type { GymPlan } from '../firebase';
import { ScrollReveal, TiltCard } from './MotionFX';

interface PlansSectionProps {
  plans: GymPlan[];
  loading: boolean;
  showToast: (msg: string, type?: 'success' | 'error') => void;
}

export function PlansSection({ plans, loading, showToast }: PlansSectionProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<GymPlan | null>(null);
  const [name, setName] = useState('');
  const [durationMonths, setDurationMonths] = useState('1');
  const [price, setPrice] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [formError, setFormError] = useState('');

  const openCreate = () => {
    setEditing(null);
    setName('');
    setDurationMonths('1');
    setPrice('');
    setDescription('');
    setFormError('');
    setModalOpen(true);
  };

  const openEdit = (plan: GymPlan) => {
    setEditing(plan);
    setName(plan.name);
    setDurationMonths(String(plan.durationMonths));
    setPrice(String(plan.price));
    setDescription(plan.description || '');
    setFormError('');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const cleanName = clipStr(name, 60);
    const cleanMonths = Math.round(Number(durationMonths));
    const cleanPrice = Number(price);
    const cleanDesc = clipStr(description, 240);

    if (cleanName.length < 2) {
      setFormError('Plan name must be at least 2 characters.');
      return;
    }
    if (!Number.isFinite(cleanMonths) || cleanMonths < 1 || cleanMonths > 60) {
      setFormError('Duration must be between 1 and 60 months.');
      return;
    }
    if (!Number.isFinite(cleanPrice) || cleanPrice < 0 || cleanPrice > 1000000) {
      setFormError('Enter a valid price in INR (0 to 10,00,000).');
      return;
    }

    setSaving(true);
    try {
      if (editing) {
        await updateDoc(doc(db, 'plans', editing.id), {
          name: cleanName,
          durationMonths: cleanMonths,
          price: cleanPrice,
          description: cleanDesc,
          updatedAt: serverTimestamp(),
        });
        showToast(`Updated plan "${cleanName}".`, 'success');
      } else {
        const id = makeRecordId('PLAN');
        await setDoc(doc(db, 'plans', id), {
          id,
          name: cleanName,
          durationMonths: cleanMonths,
          price: cleanPrice,
          description: cleanDesc,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        showToast(`Created plan "${cleanName}".`, 'success');
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save plan.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (plan: GymPlan) => {
    setDeletingId(plan.id);
    try {
      await deleteDoc(doc(db, 'plans', plan.id));
      setConfirmDeleteId(null);
      showToast(`Deleted plan "${plan.name}".`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not delete plan.', 'error');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold tracking-[0.22em] text-zinc-500 uppercase">Memberships</p>
          <h1 className="font-display text-4xl sm:text-5xl tracking-wide leading-none mt-1">
            GYM <span className="text-[#C6FF3E]">PLANS</span>
          </h1>
          <p className="text-sm text-zinc-500 mt-2">
            Create, edit, and delete membership plans in rupees. Clients see these live on their dashboard.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#C6FF3E] text-black text-xs font-extrabold hover:bg-[#D4FF6B]"
        >
          <Plus className="w-4 h-4" /> Create Plan
        </button>
      </div>

      {loading ? (
        <div className="bg-[#141416] border border-white/[0.07] rounded-3xl p-12 flex flex-col items-center justify-center gap-3 text-zinc-500">
          <Loader2 className="w-6 h-6 animate-spin text-[#C6FF3E]" />
          <p className="text-xs font-semibold">Loading membership plans...</p>
        </div>
      ) : plans.length === 0 ? (
        <div className="bg-[#141416] border border-dashed border-white/[0.12] rounded-3xl p-12 text-center">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-white/[0.05] grid place-items-center text-zinc-500">
            <Layers className="w-6 h-6" />
          </div>
          <p className="font-bold text-sm mt-3">No membership plans yet</p>
          <p className="text-xs text-zinc-500 mt-1 max-w-sm mx-auto">
            Click &quot;Create Plan&quot; to add your first real membership package in INR.
          </p>
        </div>
      ) : (
        <ScrollReveal>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {plans.map(plan => {
              const monthly = Math.round(plan.price / Math.max(1, plan.durationMonths));
              return (
                <TiltCard
                  key={plan.id}
                  className="bg-[#141416] border border-white/[0.07] rounded-3xl p-6 flex flex-col justify-between gap-5"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <span className="px-2.5 py-1 rounded-full bg-[#C6FF3E]/12 border border-[#C6FF3E]/25 text-[#C6FF3E] text-[10px] font-extrabold uppercase tracking-wider">
                        {plan.durationMonths} {plan.durationMonths === 1 ? 'Month' : 'Months'}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEdit(plan)}
                          aria-label={`Edit ${plan.name}`}
                          className="w-8 h-8 rounded-lg border border-white/[0.1] bg-white/[0.04] hover:bg-white/[0.1] grid place-items-center"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(plan.id)}
                          aria-label={`Delete ${plan.name}`}
                          className="w-8 h-8 rounded-lg border border-red-400/25 bg-red-400/10 text-red-300 hover:bg-red-400/20 grid place-items-center"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <h2 className="font-display text-3xl tracking-wide mt-4">{plan.name.toUpperCase()}</h2>
                    <p className="text-xs text-zinc-500 mt-2 min-h-[34px]">
                      {plan.description || 'Full access FORGE gym membership plan.'}
                    </p>
                  </div>

                  <div>
                    <div className="flex items-baseline gap-1.5">
                      <IndianRupee className="w-5 h-5 text-[#C6FF3E] self-center" />
                      <span className="font-display text-4xl tracking-wide">
                        {plan.price.toLocaleString('en-IN')}
                      </span>
                      <span className="text-xs text-zinc-500 font-semibold">
                        / {plan.durationMonths} mo
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-500 mt-1">
                      Approx. ₹{monthly.toLocaleString('en-IN')} per month
                    </p>

                    {confirmDeleteId === plan.id && (
                      <div className="mt-4 pt-3 border-t border-white/[0.08] flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-red-300">Delete plan?</span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2.5 py-1 rounded-lg border border-white/[0.1] text-[11px] font-bold"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            disabled={deletingId === plan.id}
                            onClick={() => handleDelete(plan)}
                            className="px-2.5 py-1 rounded-lg bg-red-500 text-white text-[11px] font-bold flex items-center gap-1"
                          >
                            {deletingId === plan.id && <Loader2 className="w-3 h-3 animate-spin" />}
                            Delete
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </TiltCard>
              );
            })}
          </div>
        </ScrollReveal>
      )}

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="forge-modal-backdrop fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#161618] border border-white/[0.1] rounded-3xl w-full max-w-md p-6 relative">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              aria-label="Close modal"
              className="w-9 h-9 rounded-xl border border-white/[0.1] bg-white/[0.04] hover:bg-white/[0.1] grid place-items-center absolute top-4 right-4"
            >
              <X className="w-4 h-4" />
            </button>

            <p className="text-[11px] font-bold tracking-[0.2em] text-[#C6FF3E] uppercase">
              {editing ? 'Edit Plan' : 'New Plan'}
            </p>
            <h2 className="font-display text-3xl tracking-wide mt-1">
              {editing ? editing.name.toUpperCase() : 'CREATE PLAN'}
            </h2>

            <form onSubmit={handleSave} className="mt-5 space-y-3.5">
              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  Plan Name *
                </label>
                <input
                  type="text"
                  required
                  maxLength={60}
                  value={name}
                  onChange={e => setName(e.target.value)}
                  placeholder="e.g. Quarterly Pro"
                  className="mt-1 w-full rounded-xl bg-white/[0.05] border border-white/[0.1] px-3.5 py-2.5 text-sm focus:border-[#C6FF3E]/60"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                    Duration (Months) *
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={60}
                    value={durationMonths}
                    onChange={e => setDurationMonths(e.target.value)}
                    className="mt-1 w-full rounded-xl bg-white/[0.05] border border-white/[0.1] px-3.5 py-2.5 text-sm focus:border-[#C6FF3E]/60"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                    Price (₹) *
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    max={1000000}
                    value={price}
                    onChange={e => setPrice(e.target.value)}
                    placeholder="2999"
                    className="mt-1 w-full rounded-xl bg-white/[0.05] border border-white/[0.1] px-3.5 py-2.5 text-sm focus:border-[#C6FF3E]/60"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  Description
                </label>
                <textarea
                  rows={3}
                  maxLength={240}
                  value={description}
                  onChange={e => setDescription(e.target.value)}
                  placeholder="Key benefits included in this plan..."
                  className="mt-1 w-full rounded-xl bg-white/[0.05] border border-white/[0.1] px-3.5 py-2.5 text-sm resize-none focus:border-[#C6FF3E]/60"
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
                  onClick={() => setModalOpen(false)}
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
                  {editing ? 'Save Changes' : 'Create Plan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
