import { useMemo, useState } from 'react';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  Download,
  Edit3,
  IndianRupee,
  Loader2,
  Plus,
  Search,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import {
  clipStr,
  createAppNotification,
  db,
  formatShortDate,
  getMonthPrefix,
  getTodayStr,
  makeRecordId,
} from '../firebase';
import type { GymPlan, GymSettings, PaymentMethod, PaymentRecord, UserProfile } from '../firebase';
import { ScrollReveal, TiltCard } from './MotionFX';

interface PaymentsSectionProps {
  currentUser: UserProfile;
  clients: UserProfile[];
  plans: GymPlan[];
  payments: PaymentRecord[];
  settings: GymSettings;
  loading: boolean;
  canRecord: boolean;
  canDelete: boolean;
  showOverallTotal: boolean;
  showToast: (msg: string, type?: 'success' | 'error') => void;
}

const METHODS: PaymentMethod[] = ['Cash', 'UPI', 'Card'];

export function PaymentsSection({
  currentUser,
  clients,
  plans,
  payments,
  settings,
  loading,
  canRecord,
  canDelete,
  showOverallTotal,
  showToast,
}: PaymentsSectionProps) {
  const [search, setSearch] = useState('');
  const [methodFilter, setMethodFilter] = useState<'all' | PaymentMethod>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<PaymentRecord | null>(null);

  const [clientId, setClientId] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(getTodayStr());
  const [method, setMethod] = useState<PaymentMethod>('UPI');
  const [planName, setPlanName] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const todayStr = getTodayStr();
  const monthPrefix = getMonthPrefix(todayStr);

  const paidByClientId = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of payments) {
      map.set(p.clientId, (map.get(p.clientId) || 0) + p.amount);
    }
    return map;
  }, [payments]);

  const pendingDues = useMemo(() => {
    return clients
      .map(c => {
        const expected = c.planPrice || 0;
        const paid = paidByClientId.get(c.uid) || 0;
        const due = Math.max(0, expected - paid);
        return { client: c, expected, paid, due };
      })
      .filter(item => item.due > 0)
      .sort((a, b) => b.due - a.due);
  }, [clients, paidByClientId]);

  const totalPendingDue = pendingDues.reduce((s, d) => s + d.due, 0);

  const totals = useMemo(() => {
    let today = 0;
    let month = 0;
    let overall = 0;
    for (const p of payments) {
      overall += p.amount;
      if (p.date === todayStr) today += p.amount;
      if (p.date.startsWith(monthPrefix)) month += p.amount;
    }
    return { today, month, overall };
  }, [payments, todayStr, monthPrefix]);

  const sortedFiltered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...payments]
      .sort(
        (a, b) =>
          (b.date || '').localeCompare(a.date || '') ||
          (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0),
      )
      .filter(p => {
        if (methodFilter !== 'all' && p.method !== methodFilter) return false;
        if (!q) return true;
        return [p.clientName, p.plan, p.method, p.date, p.recordedByName, p.notes]
          .filter(Boolean)
          .some(v => String(v).toLowerCase().includes(q));
      });
  }, [payments, search, methodFilter]);

  const openCreateModal = (prefillClient?: UserProfile, prefillDue?: number) => {
    setEditing(null);
    const firstClient = prefillClient || clients[0];
    setClientId(firstClient?.uid || '');
    const matchedPlan = firstClient?.plan
      ? plans.find(p => p.name.toLowerCase() === firstClient.plan?.toLowerCase())
      : plans[0];
    setPlanName(firstClient?.plan || matchedPlan?.name || '');
    if (prefillDue && prefillDue > 0) {
      setAmount(String(prefillDue));
    } else if (firstClient?.planPrice && firstClient.planPrice > 0) {
      const due = Math.max(0, firstClient.planPrice - (paidByClientId.get(firstClient.uid) || 0));
      setAmount(String(due > 0 ? due : firstClient.planPrice));
    } else {
      setAmount(matchedPlan ? String(matchedPlan.price) : '');
    }
    setDate(getTodayStr());
    setMethod('UPI');
    setNotes('');
    setFormError('');
    setModalOpen(true);
  };

  const openEditModal = (payment: PaymentRecord) => {
    setEditing(payment);
    setClientId(payment.clientId);
    setPlanName(payment.plan);
    setAmount(String(payment.amount));
    setDate(payment.date);
    setMethod(payment.method);
    setNotes(payment.notes || '');
    setFormError('');
    setModalOpen(true);
  };

  const handleClientChange = (nextClientId: string) => {
    setClientId(nextClientId);
    const client = clients.find(c => c.uid === nextClientId);
    if (client?.plan) {
      setPlanName(client.plan);
      const due = Math.max(0, (client.planPrice || 0) - (paidByClientId.get(client.uid) || 0));
      if (due > 0) {
        setAmount(String(due));
      } else {
        const matched = plans.find(p => p.name.toLowerCase() === client.plan?.toLowerCase());
        if (matched) setAmount(String(matched.price));
      }
    }
  };

  const handlePlanSelect = (nextPlanName: string) => {
    setPlanName(nextPlanName);
    const matched = plans.find(p => p.name === nextPlanName);
    if (matched) setAmount(String(matched.price));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const client = clients.find(c => c.uid === clientId);
    const numericAmount = Number(amount);
    const cleanPlan = clipStr(planName, 80);
    const cleanNotes = clipStr(notes, 240);

    if (!client && !editing) {
      setFormError('Please select a client.');
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0 || numericAmount > 10000000) {
      setFormError('Please enter a valid payment amount greater than 0.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      setFormError('Please select a valid payment date.');
      return;
    }
    if (!cleanPlan) {
      setFormError('Please enter or select the plan name.');
      return;
    }

    const clientName = client
      ? clipStr(client.name || client.displayName, 80)
      : editing?.clientName || 'Client';

    setSubmitting(true);
    try {
      if (editing) {
        await updateDoc(doc(db, 'payments', editing.id), {
          clientId: client ? client.uid : editing.clientId,
          clientName,
          amount: numericAmount,
          date,
          method,
          plan: cleanPlan,
          notes: cleanNotes,
          updatedAt: serverTimestamp(),
        });
        showToast(`Updated payment for ${clientName}.`, 'success');
      } else {
        const id = makeRecordId('PAY');
        await setDoc(doc(db, 'payments', id), {
          id,
          clientId: client!.uid,
          clientName,
          amount: numericAmount,
          date,
          method,
          plan: cleanPlan,
          notes: cleanNotes,
          recordedBy: currentUser.uid,
          recordedByName: clipStr(currentUser.name || currentUser.displayName, 80),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        void createAppNotification({
          type: 'payment',
          title: 'Payment Recorded',
          body: `₹${numericAmount.toLocaleString('en-IN')} received from ${clientName} via ${method} (${cleanPlan}).`,
          targetRoles: ['owner', 'admin', 'manager'],
        });
        void createAppNotification({
          type: 'payment',
          title: 'Payment Received',
          body: `We received ₹${numericAmount.toLocaleString('en-IN')} via ${method} for ${cleanPlan}.`,
          targetRoles: ['client'],
          targetUid: client!.uid,
        });
        showToast(
          `Recorded ₹${numericAmount.toLocaleString('en-IN')} payment from ${clientName}.`,
          'success',
        );
      }
      setModalOpen(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save payment.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (payment: PaymentRecord) => {
    setDeletingId(payment.id);
    try {
      await deleteDoc(doc(db, 'payments', payment.id));
      setConfirmDeleteId(null);
      showToast(`Deleted payment ${payment.id}.`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not delete payment.', 'error');
    } finally {
      setDeletingId(null);
    }
  };

  const handleDownloadReceipt = (p: PaymentRecord) => {
    const lines = [
      `${settings.gymName || 'FORGE'} — PAYMENT RECEIPT`,
      '========================================',
      ...(settings.address ? [`Address: ${settings.address}`] : []),
      ...(settings.phone ? [`Phone: ${settings.phone}`] : []),
      ...(settings.email ? [`Email: ${settings.email}`] : []),
      '',
      `Receipt ID: ${p.id}`,
      `Date: ${formatShortDate(p.date)}`,
      `Client: ${p.clientName}`,
      `Plan: ${p.plan}`,
      `Payment Method: ${p.method}`,
      `Amount Paid: INR ${p.amount.toLocaleString('en-IN')}`,
      `Recorded By: ${p.recordedByName || 'Staff'}`,
      ...(p.notes ? [`Notes: ${p.notes}`] : []),
      '',
      'Thank you for training with us!',
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(settings.gymName || 'FORGE').replace(/\s+/g, '_')}_Receipt_${p.id}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast(`Downloaded receipt for ${p.clientName}.`, 'success');
  };

  const methodBadge = (m: PaymentMethod) => {
    if (m === 'UPI') return 'bg-purple-400/15 text-purple-300 border-purple-400/30';
    if (m === 'Card') return 'bg-sky-400/15 text-sky-300 border-sky-400/25';
    return 'bg-emerald-400/15 text-emerald-300 border-emerald-400/25';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold tracking-[0.22em] text-zinc-500 uppercase">Billing &amp; Revenue</p>
          <h1 className="font-display text-4xl sm:text-5xl tracking-wide leading-none mt-1">
            {showOverallTotal ? 'REVENUE &' : ''} <span className="text-[#C6FF3E]">PAYMENTS</span>
          </h1>
          <p className="text-sm text-zinc-500 mt-2">
            Real INR collections, pending client dues, and downloadable receipts.
          </p>
        </div>

        {canRecord && (
          <button
            type="button"
            onClick={() => openCreateModal()}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#C6FF3E] text-black text-xs font-extrabold hover:bg-[#D4FF6B]"
          >
            <Plus className="w-4 h-4" /> Record Payment
          </button>
        )}
      </div>

      {/* Collection KPIs */}
      <div className={`grid grid-cols-1 sm:grid-cols-2 ${showOverallTotal ? 'lg:grid-cols-4' : 'lg:grid-cols-3'} gap-4`}>
        <TiltCard className="bg-[#141416] border border-white/[0.07] rounded-3xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-zinc-500 uppercase tracking-wider">Today&apos;s Collection</span>
            <IndianRupee className="w-4 h-4 text-[#C6FF3E]" />
          </div>
          <p className="font-display text-4xl mt-2 text-[#C6FF3E]">
            ₹{totals.today.toLocaleString('en-IN')}
          </p>
          <p className="text-xs text-zinc-500 mt-1">{formatShortDate(todayStr)}</p>
        </TiltCard>

        <TiltCard className="bg-[#141416] border border-white/[0.07] rounded-3xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-zinc-500 uppercase tracking-wider">This Month</span>
            <CreditCard className="w-4 h-4 text-sky-300" />
          </div>
          <p className="font-display text-4xl mt-2">₹{totals.month.toLocaleString('en-IN')}</p>
          <p className="text-xs text-zinc-500 mt-1">
            {payments.filter(p => p.date.startsWith(monthPrefix)).length} payments recorded
          </p>
        </TiltCard>

        {showOverallTotal && (
          <TiltCard className="bg-[#141416] border border-white/[0.07] rounded-3xl p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-zinc-500 uppercase tracking-wider">Overall Total</span>
              <Wallet className="w-4 h-4 text-emerald-400" />
            </div>
            <p className="font-display text-4xl mt-2 text-emerald-400">
              ₹{totals.overall.toLocaleString('en-IN')}
            </p>
            <p className="text-xs text-zinc-500 mt-1">{payments.length} total transactions</p>
          </TiltCard>
        )}

        <TiltCard className="bg-[#141416] border border-white/[0.07] rounded-3xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-zinc-500 uppercase tracking-wider">Pending Dues</span>
            <AlertTriangle className="w-4 h-4 text-orange-400" />
          </div>
          <p className="font-display text-4xl mt-2 text-orange-400">
            ₹{totalPendingDue.toLocaleString('en-IN')}
          </p>
          <p className="text-xs text-zinc-500 mt-1">
            {pendingDues.length} {pendingDues.length === 1 ? 'client' : 'clients'} with balance due
          </p>
        </TiltCard>
      </div>

      {/* Pending Dues Panel */}
      {pendingDues.length > 0 && (
        <ScrollReveal>
          <div className="bg-[#141416] border border-orange-400/20 rounded-3xl p-5">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h2 className="font-display text-2xl tracking-wide flex items-center gap-2 text-orange-300">
                <AlertTriangle className="w-5 h-5" /> PENDING DUES
              </h2>
              <span className="text-xs text-zinc-500 font-semibold">
                Plan Price − Recorded Payments
              </span>
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {pendingDues.map(({ client, expected, paid, due }) => (
                <div
                  key={client.uid}
                  className="rounded-2xl border border-white/[0.07] bg-white/[0.03] p-4 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-bold truncate">{client.name || client.displayName}</p>
                    <p className="text-[11px] text-zinc-500 mt-0.5 truncate">
                      {client.plan || 'Plan'} · Paid ₹{paid.toLocaleString('en-IN')} / ₹{expected.toLocaleString('en-IN')}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-display text-xl text-orange-400">₹{due.toLocaleString('en-IN')}</p>
                    {canRecord && (
                      <button
                        type="button"
                        onClick={() => openCreateModal(client, due)}
                        className="mt-1 px-2.5 py-1 rounded-lg bg-[#C6FF3E] text-black text-[10px] font-extrabold hover:bg-[#D4FF6B]"
                      >
                        Collect
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </ScrollReveal>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['all', ...METHODS] as Array<'all' | PaymentMethod>).map(m => (
            <button
              key={m}
              type="button"
              onClick={() => setMethodFilter(m)}
              className={`px-3.5 py-2 rounded-xl border text-xs font-bold transition ${
                methodFilter === m
                  ? 'bg-[#C6FF3E] text-black border-[#C6FF3E]'
                  : 'border-white/[0.08] bg-[#141416] text-zinc-400 hover:bg-white/[0.06]'
              }`}
            >
              {m === 'all' ? 'All Methods' : m}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 rounded-xl border border-white/[0.08] bg-[#141416] px-3.5 py-2.5 w-full sm:w-72">
          <Search className="w-4 h-4 text-zinc-500 shrink-0" />
          <input
            type="text"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search client, plan, date..."
            className="bg-transparent text-xs w-full placeholder:text-zinc-600"
          />
          {search && (
            <button type="button" onClick={() => setSearch('')} className="text-zinc-500 hover:text-white">
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Transactions Table */}
      <ScrollReveal>
        <div className="bg-[#141416] border border-white/[0.07] rounded-3xl overflow-hidden">
          {loading ? (
            <div className="p-12 flex flex-col items-center justify-center gap-3 text-zinc-500">
              <Loader2 className="w-6 h-6 animate-spin text-[#C6FF3E]" />
              <p className="text-xs font-semibold">Loading payments...</p>
            </div>
          ) : sortedFiltered.length === 0 ? (
            <div className="p-12 text-center">
              <div className="w-12 h-12 mx-auto rounded-2xl bg-white/[0.05] grid place-items-center text-zinc-500">
                <IndianRupee className="w-6 h-6" />
              </div>
              <p className="font-bold text-sm mt-3">No payments recorded yet</p>
              <p className="text-xs text-zinc-500 mt-1">
                {canRecord
                  ? 'Click "Record Payment" to log your first Cash, UPI, or Card transaction.'
                  : 'Payments recorded by the Owner, Admin, or Manager will appear here.'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[780px]">
                <thead>
                  <tr className="border-b border-white/[0.07] text-[10px] font-extrabold uppercase tracking-wider text-zinc-500">
                    <th className="py-3.5 px-5">Client</th>
                    <th className="py-3.5 px-4">Plan</th>
                    <th className="py-3.5 px-4">Date</th>
                    <th className="py-3.5 px-4">Method</th>
                    <th className="py-3.5 px-4">Recorded By</th>
                    <th className="py-3.5 px-4 text-right">Amount</th>
                    <th className="py-3.5 px-5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] text-xs">
                  {sortedFiltered.map(p => (
                    <tr key={p.id} className="hover:bg-white/[0.025] transition">
                      <td className="py-3.5 px-5">
                        <p className="font-bold text-sm">{p.clientName}</p>
                        {p.notes && <p className="text-[11px] text-zinc-500 mt-0.5 truncate max-w-[200px]">{p.notes}</p>}
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-zinc-300">{p.plan}</td>
                      <td className="py-3.5 px-4 text-zinc-400">{formatShortDate(p.date)}</td>
                      <td className="py-3.5 px-4">
                        <span className={`px-2.5 py-1 rounded-full border text-[10px] font-bold ${methodBadge(p.method)}`}>
                          {p.method}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-zinc-500">{p.recordedByName || 'Staff'}</td>
                      <td className="py-3.5 px-4 text-right font-display text-xl text-[#C6FF3E]">
                        ₹{p.amount.toLocaleString('en-IN')}
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        {confirmDeleteId === p.id ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1 rounded-lg border border-white/[0.1] text-[10px] font-bold"
                            >
                              No
                            </button>
                            <button
                              type="button"
                              disabled={deletingId === p.id}
                              onClick={() => void handleDelete(p)}
                              className="px-2 py-1 rounded-lg bg-red-500 text-white text-[10px] font-bold flex items-center gap-1"
                            >
                              {deletingId === p.id && <Loader2 className="w-3 h-3 animate-spin" />}
                              Delete
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleDownloadReceipt(p)}
                              title="Download receipt"
                              aria-label="Download receipt"
                              className="p-1.5 rounded-lg border border-white/[0.1] bg-white/[0.04] hover:bg-white/[0.1]"
                            >
                              <Download className="w-3.5 h-3.5 text-[#C6FF3E]" />
                            </button>
                            {canRecord && (
                              <button
                                type="button"
                                onClick={() => openEditModal(p)}
                                title="Edit payment"
                                aria-label="Edit payment"
                                className="p-1.5 rounded-lg border border-white/[0.1] bg-white/[0.04] hover:bg-white/[0.1]"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {canDelete && (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(p.id)}
                                title="Delete payment"
                                aria-label="Delete payment"
                                className="p-1.5 rounded-lg border border-red-400/25 bg-red-400/10 text-red-300 hover:bg-red-400/20"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </ScrollReveal>

      {/* Add / Edit Payment Modal */}
      {modalOpen && (
        <div className="forge-modal-backdrop fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#161618] border border-white/[0.1] rounded-3xl w-full max-w-md p-6 relative max-h-[90vh] overflow-y-auto">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              aria-label="Close modal"
              className="w-9 h-9 rounded-xl border border-white/[0.1] bg-white/[0.04] hover:bg-white/[0.1] grid place-items-center absolute top-4 right-4"
            >
              <X className="w-4 h-4" />
            </button>

            <p className="text-[11px] font-bold tracking-[0.2em] text-[#C6FF3E] uppercase">
              {editing ? 'Edit Transaction' : 'New Transaction'}
            </p>
            <h2 className="font-display text-3xl tracking-wide mt-1">
              {editing ? 'UPDATE PAYMENT' : 'RECORD PAYMENT'}
            </h2>

            <form onSubmit={e => void handleSubmit(e)} className="mt-5 space-y-3.5">
              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  Client *
                </label>
                <select
                  required
                  value={clientId}
                  onChange={e => handleClientChange(e.target.value)}
                  className="mt-1 w-full rounded-xl bg-white/[0.05] border border-white/[0.1] px-3.5 py-2.5 text-sm"
                >
                  <option value="">-- Select client --</option>
                  {clients.map(c => (
                    <option key={c.uid} value={c.uid}>
                      {c.name || c.displayName} ({c.email})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  Plan Name *
                </label>
                {plans.length > 0 ? (
                  <div className="space-y-2 mt-1">
                    <select
                      value={plans.some(p => p.name === planName) ? planName : ''}
                      onChange={e => {
                        if (e.target.value) handlePlanSelect(e.target.value);
                      }}
                      className="w-full rounded-xl bg-white/[0.05] border border-white/[0.1] px-3.5 py-2.5 text-sm"
                    >
                      <option value="">Quick-pick a plan...</option>
                      {plans.map(p => (
                        <option key={p.id} value={p.name}>
                          {p.name} — ₹{p.price.toLocaleString('en-IN')}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      required
                      maxLength={80}
                      value={planName}
                      onChange={e => setPlanName(e.target.value)}
                      placeholder="Or type custom plan name"
                      className="w-full rounded-xl bg-white/[0.05] border border-white/[0.1] px-3.5 py-2 text-xs"
                    />
                  </div>
                ) : (
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={planName}
                    onChange={e => setPlanName(e.target.value)}
                    placeholder="e.g. Monthly Membership"
                    className="mt-1 w-full rounded-xl bg-white/[0.05] border border-white/[0.1] px-3.5 py-2.5 text-sm"
                  />
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                    Amount (₹) *
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={10000000}
                    value={amount}
                    onChange={e => setAmount(e.target.value)}
                    placeholder="2000"
                    className="mt-1 w-full rounded-xl bg-white/[0.05] border border-white/[0.1] px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                    Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={e => setDate(e.target.value)}
                    className="mt-1 w-full rounded-xl bg-white/[0.05] border border-white/[0.1] px-3 py-2.5 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  Payment Method *
                </label>
                <div className="mt-1.5 grid grid-cols-3 gap-2">
                  {METHODS.map(m => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMethod(m)}
                      className={`py-2.5 rounded-xl border text-xs font-extrabold transition ${
                        method === m
                          ? 'bg-[#C6FF3E] text-black border-[#C6FF3E]'
                          : 'border-white/[0.1] bg-white/[0.03] text-zinc-400 hover:bg-white/[0.07]'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  Notes (Optional)
                </label>
                <input
                  type="text"
                  maxLength={240}
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  placeholder="Reference ID or note..."
                  className="mt-1 w-full rounded-xl bg-white/[0.05] border border-white/[0.1] px-3.5 py-2.5 text-sm"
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
                  disabled={submitting || (!editing && clients.length === 0)}
                  className="px-5 py-2.5 rounded-xl bg-[#C6FF3E] text-black text-xs font-extrabold hover:bg-[#D4FF6B] disabled:opacity-60 flex items-center gap-2"
                >
                  {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                  {editing ? 'Update Payment' : 'Save Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
