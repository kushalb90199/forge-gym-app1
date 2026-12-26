import { useMemo, useState } from 'react';
import { deleteDoc, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import {
  Calendar,
  CheckCircle2,
  Edit3,
  Loader2,
  Mail,
  Phone,
  Search,
  Trash2,
  UserCheck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  addMonthsToDate,
  clipStr,
  createAppNotification,
  db,
  formatShortDate,
  getAvatarInitials,
  getDaysLeft,
  getMembershipHealth,
  getTodayStr,
  isSafeAvatarUrl,
} from '../firebase';
import type {
  ApprovalStatus,
  GymPlan,
  MembershipHealth,
  PaymentRecord,
  UserProfile,
} from '../firebase';
import { ScrollReveal, TiltCard } from './MotionFX';

interface ClientsSectionProps {
  users: UserProfile[];
  plans: GymPlan[];
  payments: PaymentRecord[];
  loading: boolean;
  canEdit: boolean;
  showToast: (msg: string, type?: 'success' | 'error') => void;
}

const HEALTH_BADGE: Record<MembershipHealth, { label: string; cls: string }> = {
  active: { label: 'Active', cls: 'bg-emerald-400/15 text-emerald-300 border-emerald-400/25' },
  expiring: { label: 'Expiring Soon', cls: 'bg-orange-400/15 text-orange-300 border-orange-400/30' },
  expired: { label: 'Expired', cls: 'bg-red-400/15 text-red-300 border-red-400/25' },
  pending: { label: 'Pending Approval', cls: 'bg-amber-400/15 text-amber-300 border-amber-400/25' },
  rejected: { label: 'Rejected', cls: 'bg-red-400/15 text-red-300 border-red-400/25' },
  none: { label: 'No Plan', cls: 'bg-white/[0.06] text-zinc-400 border-white/[0.1]' },
};

export function ClientsSection({
  users,
  plans,
  payments,
  loading,
  canEdit,
  showToast,
}: ClientsSectionProps) {
  const [query, setQuery] = useState('');
  const [healthFilter, setHealthFilter] = useState<'all' | MembershipHealth>('all');

  // Edit / Approve modal state
  const [editing, setEditing] = useState<UserProfile | null>(null);
  const [modalMode, setModalMode] = useState<'edit' | 'approve'>('edit');
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [selectedPlanId, setSelectedPlanId] = useState('');
  const [planPriceDraft, setPlanPriceDraft] = useState('0');
  const [startDate, setStartDate] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [coachId, setCoachId] = useState('');
  const [approvalDraft, setApprovalDraft] = useState<ApprovalStatus>('approved');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  // Reject / Delete state
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyUid, setBusyUid] = useState<string | null>(null);

  const clients = useMemo(() => users.filter(u => u.role === 'client'), [users]);
  const coaches = useMemo(
    () => users.filter(u => u.role === 'coach' && (u.status || 'active') === 'active'),
    [users],
  );

  const paidByClientId = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of payments) {
      map.set(p.clientId, (map.get(p.clientId) || 0) + p.amount);
    }
    return map;
  }, [payments]);

  const counts = useMemo(() => {
    let active = 0;
    let pending = 0;
    let expiring = 0;
    let expired = 0;
    for (const c of clients) {
      const h = getMembershipHealth(c.planExpiryDate, c.approvalStatus);
      if (h === 'active') active += 1;
      else if (h === 'pending') pending += 1;
      else if (h === 'expiring') expiring += 1;
      else if (h === 'expired') expired += 1;
    }
    return { total: clients.length, active, pending, expiring, expired };
  }, [clients]);

  const filteredClients = useMemo(() => {
    const q = query.trim().toLowerCase();
    return clients.filter(c => {
      const h = getMembershipHealth(c.planExpiryDate, c.approvalStatus);
      if (healthFilter !== 'all' && h !== healthFilter) return false;
      if (!q) return true;
      return [c.displayName, c.name, c.phone, c.email, c.plan, c.assignedCoachName]
        .filter(Boolean)
        .some(v => String(v).toLowerCase().includes(q));
    });
  }, [clients, query, healthFilter]);

  const openModal = (client: UserProfile, mode: 'edit' | 'approve') => {
    setEditing(client);
    setModalMode(mode);
    setEditName(client.name || client.displayName);
    setEditPhone(client.phone || '');
    const matchedPlan =
      plans.find(p => p.id === client.planId) ||
      plans.find(p => client.plan && p.name.toLowerCase() === client.plan.toLowerCase()) ||
      (mode === 'approve' ? plans[0] || null : null);
    const initStart = client.planStartDate || getTodayStr();
    setSelectedPlanId(matchedPlan?.id || '');
    setPlanPriceDraft(
      String(matchedPlan ? matchedPlan.price : typeof client.planPrice === 'number' ? client.planPrice : 0),
    );
    setStartDate(initStart);
    setExpiryDate(
      client.planExpiryDate ||
        (matchedPlan ? addMonthsToDate(initStart, matchedPlan.durationMonths) : ''),
    );
    setCoachId(client.assignedCoachId || '');
    setApprovalDraft(mode === 'approve' ? 'approved' : client.approvalStatus || 'approved');
    setFormError('');
  };

  const handlePlanChange = (nextPlanId: string) => {
    setSelectedPlanId(nextPlanId);
    const plan = plans.find(p => p.id === nextPlanId);
    if (plan) {
      setPlanPriceDraft(String(plan.price));
      if (startDate) {
        setExpiryDate(addMonthsToDate(startDate, plan.durationMonths));
      }
    }
  };

  const handleStartDateChange = (nextStart: string) => {
    setStartDate(nextStart);
    const plan = plans.find(p => p.id === selectedPlanId);
    if (plan && nextStart) {
      setExpiryDate(addMonthsToDate(nextStart, plan.durationMonths));
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setFormError('');

    const cleanName = clipStr(editName, 80);
    const cleanPhone = clipStr(editPhone, 30);
    const plan = plans.find(p => p.id === selectedPlanId) || null;
    const coach = coaches.find(c => c.uid === coachId) || null;
    const numericPrice = Math.max(0, Number(planPriceDraft) || 0);

    if (!cleanName) {
      setFormError('Client name cannot be empty.');
      return;
    }
    if (startDate && !/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
      setFormError('Start date must be in YYYY-MM-DD format.');
      return;
    }
    if (expiryDate && !/^\d{4}-\d{2}-\d{2}$/.test(expiryDate)) {
      setFormError('Expiry date must be in YYYY-MM-DD format.');
      return;
    }
    if (numericPrice > 1000000) {
      setFormError('Plan price cannot exceed ₹10,00,000.');
      return;
    }
    if (modalMode === 'approve' && plans.length > 0 && !plan) {
      setFormError('Please select a membership plan to approve this client.');
      return;
    }

    const computedExpiry =
      plan && startDate && !expiryDate
        ? addMonthsToDate(startDate, plan.durationMonths)
        : expiryDate;

    const nextApproval: ApprovalStatus = modalMode === 'approve' ? 'approved' : approvalDraft;

    setSaving(true);
    try {
      await updateDoc(doc(db, 'users', editing.uid), {
        displayName: cleanName,
        name: cleanName,
        phone: cleanPhone,
        approvalStatus: nextApproval,
        status: 'active',
        plan: plan ? plan.name : nextApproval === 'pending' ? '' : editing.plan || '',
        planId: plan ? plan.id : '',
        planPrice: plan ? numericPrice : numericPrice,
        planStartDate: plan || startDate ? startDate || '' : '',
        planExpiryDate: plan || computedExpiry ? computedExpiry || '' : '',
        assignedCoachId: coach ? coach.uid : '',
        assignedCoachName: coach ? clipStr(coach.name || coach.displayName, 80) : '',
        updatedAt: serverTimestamp(),
      });

      if (modalMode === 'approve') {
        void createAppNotification({
          type: 'approval',
          title: 'Membership Approved',
          body: plan
            ? `Your ${plan.name} plan is active until ${formatShortDate(computedExpiry)}.`
            : 'Your FORGE account has been approved by the front desk.',
          targetRoles: ['client'],
          targetUid: editing.uid,
        });
        showToast(`Approved ${cleanName}'s membership.`, 'success');
      } else {
        showToast(`Updated ${cleanName}.`, 'success');
      }
      setEditing(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not update client.');
    } finally {
      setSaving(false);
    }
  };

  const handleReject = async (client: UserProfile) => {
    setBusyUid(client.uid);
    try {
      await updateDoc(doc(db, 'users', client.uid), {
        approvalStatus: 'rejected',
        plan: '',
        planId: '',
        planPrice: 0,
        planStartDate: '',
        planExpiryDate: '',
        updatedAt: serverTimestamp(),
      });
      void createAppNotification({
        type: 'approval',
        title: 'Membership Request Rejected',
        body: 'Please contact the FORGE front desk for more information.',
        targetRoles: ['client'],
        targetUid: client.uid,
      });
      showToast(`Marked ${client.name || client.displayName} as rejected.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not reject client.', 'error');
    } finally {
      setBusyUid(null);
    }
  };

  const handleDelete = async (client: UserProfile) => {
    setBusyUid(client.uid);
    try {
      await deleteDoc(doc(db, 'users', client.uid));
      setConfirmDeleteId(null);
      showToast(`Removed ${client.name || client.displayName} from directory.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not delete client.', 'error');
    } finally {
      setBusyUid(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-[11px] font-bold tracking-[0.22em] text-zinc-500 uppercase">Directory</p>
        <h1 className="font-display text-4xl sm:text-5xl tracking-wide leading-none mt-1">
          ALL <span className="text-[#C6FF3E]">CLIENTS</span>
        </h1>
        <p className="text-sm text-zinc-500 mt-2">
          Approve pending registrations, assign plans &amp; coaches, and track real payment totals.
        </p>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <TiltCard className="bg-[#141416] border border-white/[0.07] rounded-3xl p-5">
          <p className="text-xs font-bold text-zinc-500 uppercase tracking-wider">Total</p>
          <p className="font-display text-4xl mt-2">{counts.total}</p>
        </TiltCard>
        <TiltCard className="bg-[#141416] border border-white/[0.07] rounded-3xl p-5">
          <p className="text-xs font-bold text-zinc-500 uppercase tracking-wider">Pending</p>
          <p className="font-display text-4xl mt-2 text-amber-300">{counts.pending}</p>
        </TiltCard>
        <TiltCard className="bg-[#141416] border border-white/[0.07] rounded-3xl p-5">
          <p className="text-xs font-bold text-zinc-500 uppercase tracking-wider">Active</p>
          <p className="font-display text-4xl mt-2 text-emerald-400">{counts.active}</p>
        </TiltCard>
        <TiltCard className="bg-[#141416] border border-white/[0.07] rounded-3xl p-5">
          <p className="text-xs font-bold text-zinc-500 uppercase tracking-wider">Expiring ≤ 7d</p>
          <p className="font-display text-4xl mt-2 text-orange-400">{counts.expiring}</p>
        </TiltCard>
        <TiltCard className="bg-[#141416] border border-white/[0.07] rounded-3xl p-5">
          <p className="text-xs font-bold text-zinc-500 uppercase tracking-wider">Expired</p>
          <p className="font-display text-4xl mt-2 text-red-400">{counts.expired}</p>
        </TiltCard>
      </div>

      {/* Filter & Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['all', 'All'],
              ['pending', `Pending (${counts.pending})`],
              ['active', 'Active'],
              ['expiring', 'Expiring ≤ 7d'],
              ['expired', 'Expired'],
              ['rejected', 'Rejected'],
            ] as Array<['all' | MembershipHealth, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setHealthFilter(key)}
              className={`px-3.5 py-2 rounded-xl border text-xs font-bold transition ${
                healthFilter === key
                  ? 'bg-[#C6FF3E] text-black border-[#C6FF3E]'
                  : 'border-white/[0.08] bg-[#141416] text-zinc-400 hover:bg-white/[0.06]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-white/[0.08] bg-[#141416] px-3.5 py-2.5 w-full sm:w-72">
          <Search className="w-4 h-4 text-zinc-500 shrink-0" />
          <input
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search by name or phone..."
            className="bg-transparent text-xs w-full placeholder:text-zinc-600"
          />
          {query && (
            <button type="button" onClick={() => setQuery('')} className="text-zinc-500 hover:text-white">
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Table */}
      <ScrollReveal>
        <div className="bg-[#141416] border border-white/[0.07] rounded-3xl overflow-hidden">
          {loading ? (
            <div className="p-12 flex flex-col items-center justify-center gap-3 text-zinc-500">
              <Loader2 className="w-6 h-6 animate-spin text-[#C6FF3E]" />
              <p className="text-xs font-semibold">Loading clients...</p>
            </div>
          ) : filteredClients.length === 0 ? (
            <div className="p-12 text-center">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-white/[0.05] grid place-items-center text-zinc-500">
                <Users className="w-6 h-6" />
              </div>
              <p className="font-bold text-sm mt-3">No clients found</p>
              <p className="text-xs text-zinc-500 mt-1">
                {query || healthFilter !== 'all'
                  ? 'Try adjusting your search or filter.'
                  : 'Clients who register from the Sign Up page will appear here live.'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[920px]">
                <thead>
                  <tr className="border-b border-white/[0.07] text-[10px] font-extrabold uppercase tracking-wider text-zinc-500">
                    <th className="py-3.5 px-5">Client</th>
                    <th className="py-3.5 px-4">Phone</th>
                    <th className="py-3.5 px-4">Plan</th>
                    <th className="py-3.5 px-4">Expiry</th>
                    <th className="py-3.5 px-4">Coach</th>
                    <th className="py-3.5 px-4">Total Paid</th>
                    <th className="py-3.5 px-4">Status</th>
                    {canEdit && <th className="py-3.5 px-5 text-right">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] text-xs">
                  {filteredClients.map(client => {
                    const health = getMembershipHealth(client.planExpiryDate, client.approvalStatus);
                    const daysLeft = getDaysLeft(client.planExpiryDate);
                    const badge = HEALTH_BADGE[health];
                    const paid = paidByClientId.get(client.uid) || 0;
                    const due = Math.max(0, (client.planPrice || 0) - paid);
                    const isBusy = busyUid === client.uid;
                    const isPending = client.approvalStatus === 'pending' && !client.planExpiryDate;

                    return (
                      <tr key={client.uid} className="hover:bg-white/[0.025] transition">
                        <td className="py-3.5 px-5">
                          <div className="flex items-center gap-3">
                            {isSafeAvatarUrl(client.photoDataUrl) ? (
                              <img
                                src={client.photoDataUrl}
                                alt={client.displayName}
                                className="w-9 h-9 rounded-full object-cover border border-white/[0.1] shrink-0"
                              />
                            ) : (
                              <div className="w-9 h-9 rounded-full bg-[#C6FF3E] text-black font-extrabold text-[11px] grid place-items-center shrink-0">
                                {getAvatarInitials(client.name || client.displayName)}
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="font-bold text-sm truncate">{client.name || client.displayName}</p>
                              <p className="text-[11px] text-zinc-500 flex items-center gap-1 truncate">
                                <Mail className="w-3 h-3 shrink-0" /> {client.email}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-zinc-400">
                          <span className="inline-flex items-center gap-1.5">
                            <Phone className="w-3 h-3 text-zinc-500" />
                            {client.phone || '—'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
                          {health === 'pending' || health === 'rejected' ? (
                            <span className="text-zinc-500 font-semibold">—</span>
                          ) : (
                            <div>
                              <p className="font-bold">{client.plan || '—'}</p>
                              {(client.planPrice || 0) > 0 && (
                                <p className="text-[10px] text-zinc-500">
                                  ₹{(client.planPrice || 0).toLocaleString('en-IN')}
                                </p>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          {health === 'pending' || health === 'rejected' ? (
                            <span className="text-zinc-500">—</span>
                          ) : (
                            <div className="flex flex-col">
                              <span className="font-semibold flex items-center gap-1.5">
                                <Calendar className="w-3 h-3 text-zinc-500" />
                                {formatShortDate(client.planExpiryDate)}
                              </span>
                              {daysLeft !== null && (
                                <span
                                  className={`text-[10px] font-bold mt-0.5 ${
                                    health === 'expired'
                                      ? 'text-red-400'
                                      : health === 'expiring'
                                        ? 'text-orange-400'
                                        : 'text-emerald-400'
                                  }`}
                                >
                                  {daysLeft < 0
                                    ? `${Math.abs(daysLeft)}d overdue`
                                    : daysLeft === 0
                                      ? 'Expires today'
                                      : `${daysLeft}d left`}
                                </span>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="inline-flex items-center gap-1.5 text-zinc-300 font-semibold">
                            <UserCheck className="w-3.5 h-3.5 text-[#C6FF3E]" />
                            {client.assignedCoachName || 'Unassigned'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
                          <p className="font-bold text-[#C6FF3E]">₹{paid.toLocaleString('en-IN')}</p>
                          {due > 0 && (
                            <p className="text-[10px] font-bold text-orange-400">
                              Due ₹{due.toLocaleString('en-IN')}
                            </p>
                          )}
                        </td>
                        <td className="py-3.5 px-4">
                          <span className={`px-2.5 py-1 rounded-full border text-[10px] font-bold ${badge.cls}`}>
                            {badge.label}
                          </span>
                        </td>
                        {canEdit && (
                          <td className="py-3.5 px-5 text-right">
                            {confirmDeleteId === client.uid ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2.5 py-1 rounded-lg border border-white/[0.1] text-[11px] font-bold"
                                >
                                  No
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleDelete(client)}
                                  className="px-2.5 py-1 rounded-lg bg-red-500 text-white text-[11px] font-bold flex items-center gap-1"
                                >
                                  {isBusy && <Loader2 className="w-3 h-3 animate-spin" />}
                                  Delete
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex items-center gap-1.5">
                                {isPending && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => openModal(client, 'approve')}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#C6FF3E] text-black text-[11px] font-extrabold hover:bg-[#D4FF6B]"
                                    >
                                      <CheckCircle2 className="w-3.5 h-3.5" /> Approve
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => void handleReject(client)}
                                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-red-400/30 bg-red-400/10 text-red-300 text-[11px] font-bold hover:bg-red-400/20"
                                    >
                                      <XCircle className="w-3.5 h-3.5" /> Reject
                                    </button>
                                  </>
                                )}
                                <button
                                  type="button"
                                  onClick={() => openModal(client, 'edit')}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-white/[0.1] bg-white/[0.04] hover:bg-white/[0.1] text-[11px] font-bold"
                                >
                                  <Edit3 className="w-3.5 h-3.5 text-[#C6FF3E]" /> Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(client.uid)}
                                  aria-label={`Delete ${client.displayName}`}
                                  className="p-1.5 rounded-xl border border-red-400/25 bg-red-400/10 text-red-300 hover:bg-red-400/20"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </ScrollReveal>

      {/* Edit / Approve Modal */}
      {editing && (
        <div className="forge-modal-backdrop fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#161618] border border-white/[0.1] rounded-3xl w-full max-w-md p-6 relative max-h-[90vh] overflow-y-auto">
            <button
              type="button"
              onClick={() => setEditing(null)}
              aria-label="Close modal"
              className="w-9 h-9 rounded-xl border border-white/[0.1] bg-white/[0.04] hover:bg-white/[0.1] grid place-items-center absolute top-4 right-4"
            >
              <X className="w-4 h-4" />
            </button>

            <p className="text-[11px] font-bold tracking-[0.2em] text-[#C6FF3E] uppercase">
              {modalMode === 'approve' ? 'Approve Registration' : 'Edit Client'}
            </p>
            <h2 className="font-display text-3xl tracking-wide mt-1">
              {(editing.name || editing.displayName).toUpperCase()}
            </h2>
            <p className="text-xs text-zinc-500 mt-0.5">{editing.email}</p>

            <form onSubmit={e => void handleSave(e)} className="mt-5 space-y-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={editName}
                    onChange={e => setEditName(e.target.value)}
                    className="mt-1 w-full rounded-xl bg-white/[0.05] border border-white/[0.1] px-3 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                    Phone
                  </label>
                  <input
                    type="tel"
                    maxLength={30}
                    value={editPhone}
                    onChange={e => setEditPhone(e.target.value)}
                    placeholder="+91 ..."
                    className="mt-1 w-full rounded-xl bg-white/[0.05] border border-white/[0.1] px-3 py-2.5 text-sm"
                  />
                </div>
              </div>

              {modalMode === 'edit' && (
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                    Approval Status
                  </label>
                  <select
                    value={approvalDraft}
                    onChange={e => setApprovalDraft(e.target.value as ApprovalStatus)}
                    className="mt-1 w-full rounded-xl bg-white/[0.05] border border-white/[0.1] px-3.5 py-2.5 text-sm"
                  >
                    <option value="approved">Approved</option>
                    <option value="pending">Pending Approval</option>
                    <option value="rejected">Rejected</option>
                  </select>
                </div>
              )}

              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  Membership Plan
                </label>
                <select
                  value={selectedPlanId}
                  onChange={e => handlePlanChange(e.target.value)}
                  className="mt-1 w-full rounded-xl bg-white/[0.05] border border-white/[0.1] px-3.5 py-2.5 text-sm"
                >
                  <option value="">-- No plan --</option>
                  {plans.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.name} — {p.durationMonths} mo (₹{p.price.toLocaleString('en-IN')})
                    </option>
                  ))}
                </select>
                {plans.length === 0 && (
                  <p className="text-[11px] text-amber-300 mt-1">
                    No plans created yet. Add plans under the Plans tab first.
                  </p>
                )}
              </div>

              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  Plan Price (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  max={1000000}
                  value={planPriceDraft}
                  onChange={e => setPlanPriceDraft(e.target.value)}
                  className="mt-1 w-full rounded-xl bg-white/[0.05] border border-white/[0.1] px-3.5 py-2.5 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                    Start Date
                  </label>
                  <input
                    type="date"
                    value={startDate}
                    onChange={e => handleStartDateChange(e.target.value)}
                    className="mt-1 w-full rounded-xl bg-white/[0.05] border border-white/[0.1] px-3 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                    Expiry Date (Auto)
                  </label>
                  <input
                    type="date"
                    value={expiryDate}
                    onChange={e => setExpiryDate(e.target.value)}
                    className="mt-1 w-full rounded-xl bg-white/[0.05] border border-white/[0.1] px-3 py-2.5 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  Assigned Coach
                </label>
                <select
                  value={coachId}
                  onChange={e => setCoachId(e.target.value)}
                  className="mt-1 w-full rounded-xl bg-white/[0.05] border border-white/[0.1] px-3.5 py-2.5 text-sm"
                >
                  <option value="">Unassigned</option>
                  {coaches.map(c => (
                    <option key={c.uid} value={c.uid}>
                      {c.name || c.displayName} ({c.email})
                    </option>
                  ))}
                </select>
              </div>

              {formError && (
                <div className="rounded-xl border border-red-400/30 bg-red-400/10 px-3.5 py-2.5 text-xs font-semibold text-red-300">
                  {formError}
                </div>
              )}

              <div className="pt-2 flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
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
                  {modalMode === 'approve' ? 'Approve Client' : 'Save Client'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
