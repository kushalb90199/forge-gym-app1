import { useMemo, useState } from 'react';
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { Check, Loader2, LogIn, LogOut, Search, Users, X } from 'lucide-react';
import {
  clipStr,
  db,
  getAvatarInitials,
  getNowTimeLabel,
  getTodayHeaderLabel,
  getTodayStr,
  isSafeAvatarUrl,
} from '../firebase';
import type { AttendanceRecord, UserProfile } from '../firebase';

interface QuickCheckInModalProps {
  currentUser: UserProfile;
  clients: UserProfile[];
  attendance: AttendanceRecord[];
  onClose: () => void;
  showToast: (msg: string, type?: 'success' | 'error') => void;
}

export function QuickCheckInModal({
  currentUser,
  clients,
  attendance,
  onClose,
  showToast,
}: QuickCheckInModalProps) {
  const todayStr = getTodayStr();
  const [search, setSearch] = useState('');
  const [selectedClientId, setSelectedClientId] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(true);
  const [busy, setBusy] = useState(false);

  const todayMap = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    for (const rec of attendance) {
      if (rec.date === todayStr) map.set(rec.clientId, rec);
    }
    return map;
  }, [attendance, todayStr]);

  const filteredClients = useMemo(() => {
    const q = search.trim().toLowerCase();
    return clients.filter(c => {
      if (!q) return true;
      return [c.name, c.displayName, c.phone, c.email, c.plan]
        .filter(Boolean)
        .some(v => String(v).toLowerCase().includes(q));
    });
  }, [clients, search]);

  const selectedClient = useMemo(
    () => clients.find(c => c.uid === selectedClientId) || null,
    [clients, selectedClientId],
  );

  const selectedRecord = selectedClient ? todayMap.get(selectedClient.uid) : undefined;
  const isCurrentlyIn = Boolean(selectedRecord?.currentlyIn);

  const handleSelectClient = (client: UserProfile) => {
    setSelectedClientId(client.uid);
    setSearch(client.name || client.displayName);
    setDropdownOpen(false);
  };

  const handleToggleCheckIn = async () => {
    if (!selectedClient) return;
    const docId = `${selectedClient.uid}_${todayStr}`;
    const nowLabel = getNowTimeLabel();
    const assignedCoachId = selectedClient.assignedCoachId || '';

    setBusy(true);
    try {
      if (selectedRecord) {
        if (isCurrentlyIn) {
          await updateDoc(doc(db, 'attendance', docId), {
            status: 'Present',
            checkOutTime: nowLabel,
            currentlyIn: false,
            markedBy: currentUser.uid,
            markedByName: clipStr(currentUser.name || currentUser.displayName, 80),
            assignedCoachId,
            updatedAt: serverTimestamp(),
          });
          showToast(
            `${selectedClient.name || selectedClient.displayName} checked out at ${nowLabel}.`,
            'success',
          );
        } else {
          await updateDoc(doc(db, 'attendance', docId), {
            status: 'Present',
            checkInTime: nowLabel,
            checkOutTime: '',
            currentlyIn: true,
            markedBy: currentUser.uid,
            markedByName: clipStr(currentUser.name || currentUser.displayName, 80),
            assignedCoachId,
            updatedAt: serverTimestamp(),
          });
          showToast(
            `${selectedClient.name || selectedClient.displayName} checked in at ${nowLabel}.`,
            'success',
          );
        }
      } else {
        await setDoc(doc(db, 'attendance', docId), {
          id: docId,
          clientId: selectedClient.uid,
          clientName: clipStr(selectedClient.name || selectedClient.displayName, 80),
          date: todayStr,
          status: 'Present',
          checkInTime: nowLabel,
          checkOutTime: '',
          currentlyIn: true,
          markedBy: currentUser.uid,
          markedByName: clipStr(currentUser.name || currentUser.displayName, 80),
          assignedCoachId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        showToast(
          `${selectedClient.name || selectedClient.displayName} checked in at ${nowLabel}.`,
          'success',
        );
      }
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update check-in status.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="forge-modal-backdrop fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-[#161618] border border-white/[0.1] rounded-3xl w-full max-w-md p-6 relative">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close check-in popup"
          className="w-9 h-9 rounded-xl border border-white/[0.1] bg-white/[0.04] hover:bg-white/[0.1] grid place-items-center absolute top-4 right-4"
        >
          <X className="w-4 h-4" />
        </button>

        <p className="text-[11px] font-bold tracking-[0.2em] text-[#C6FF3E] uppercase">
          Quick Check-In · {getTodayHeaderLabel()}
        </p>
        <h2 className="font-display text-3xl tracking-wide mt-1">MEMBER CHECK IN / OUT</h2>
        <p className="text-xs text-zinc-500 mt-1">
          Search and click a real registered client below.
        </p>

        {/* Searchable Select */}
        <div className="mt-5 relative">
          <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
            Select Client
          </label>
          <div className="mt-1.5 flex items-center gap-2 rounded-xl border border-white/[0.1] bg-white/[0.05] px-3.5 py-2.5 focus-within:border-[#C6FF3E]/60">
            <Search className="w-4 h-4 text-zinc-500 shrink-0" />
            <input
              type="text"
              autoFocus
              value={search}
              onFocus={() => setDropdownOpen(true)}
              onChange={e => {
                setSearch(e.target.value);
                setSelectedClientId('');
                setDropdownOpen(true);
              }}
              placeholder="Type name, phone, or email..."
              className="bg-transparent text-sm w-full placeholder:text-zinc-600"
            />
            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setSelectedClientId('');
                  setDropdownOpen(true);
                }}
                className="text-zinc-500 hover:text-white"
                aria-label="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {dropdownOpen && (
            <div className="mt-2 max-h-60 overflow-y-auto rounded-2xl border border-white/[0.1] bg-[#121214] divide-y divide-white/[0.06]">
              {clients.length === 0 ? (
                <div className="p-6 text-center text-xs text-zinc-500">
                  <Users className="w-5 h-5 mx-auto mb-1.5 opacity-60" />
                  No registered clients yet.
                </div>
              ) : filteredClients.length === 0 ? (
                <div className="p-5 text-center text-xs text-zinc-500">
                  No clients match &quot;{search}&quot;.
                </div>
              ) : (
                filteredClients.map(client => {
                  const rec = todayMap.get(client.uid);
                  const inGym = Boolean(rec?.currentlyIn);
                  const isSel = client.uid === selectedClientId;
                  return (
                    <button
                      key={client.uid}
                      type="button"
                      onClick={() => handleSelectClient(client)}
                      className={`w-full px-3.5 py-2.5 flex items-center gap-3 text-left hover:bg-white/[0.06] transition ${
                        isSel ? 'bg-[#C6FF3E]/10' : ''
                      }`}
                    >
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
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold truncate">{client.name || client.displayName}</p>
                        <p className="text-[11px] text-zinc-500 truncate">
                          {client.phone || client.email}
                        </p>
                      </div>
                      {inGym ? (
                        <span className="px-2 py-0.5 rounded-full border border-emerald-400/25 bg-emerald-400/15 text-emerald-300 text-[10px] font-bold shrink-0">
                          In Gym
                        </span>
                      ) : rec?.checkOutTime ? (
                        <span className="px-2 py-0.5 rounded-full border border-white/[0.1] bg-white/[0.06] text-zinc-400 text-[10px] font-bold shrink-0">
                          Out {rec.checkOutTime}
                        </span>
                      ) : isSel ? (
                        <Check className="w-4 h-4 text-[#C6FF3E] shrink-0" />
                      ) : null}
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* Selected client summary */}
        {selectedClient && (
          <div className="mt-4 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <p className="font-bold text-sm truncate">
                {selectedClient.name || selectedClient.displayName}
              </p>
              <span
                className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${
                  isCurrentlyIn
                    ? 'border-emerald-400/25 bg-emerald-400/15 text-emerald-300'
                    : 'border-white/[0.1] bg-white/[0.06] text-zinc-400'
                }`}
              >
                {isCurrentlyIn ? 'Currently In' : 'Not In Gym'}
              </span>
            </div>
            <p className="text-xs text-zinc-500">
              {selectedRecord?.checkInTime
                ? `Last check-in: ${selectedRecord.checkInTime}${
                    selectedRecord.checkOutTime ? ` · Out: ${selectedRecord.checkOutTime}` : ''
                  }`
                : 'Not checked in yet today.'}
            </p>
          </div>
        )}

        <div className="mt-5 flex justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl border border-white/[0.1] text-xs font-bold hover:bg-white/[0.06]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!selectedClient || busy}
            onClick={() => void handleToggleCheckIn()}
            className={`px-5 py-2.5 rounded-xl text-xs font-extrabold disabled:opacity-50 flex items-center gap-2 transition ${
              isCurrentlyIn
                ? 'bg-orange-400 text-black hover:bg-orange-300'
                : 'bg-[#C6FF3E] text-black hover:bg-[#D4FF6B]'
            }`}
          >
            {busy ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : isCurrentlyIn ? (
              <LogOut className="w-4 h-4" />
            ) : (
              <LogIn className="w-4 h-4" />
            )}
            {isCurrentlyIn ? 'Check Out' : 'Check In'}
          </button>
        </div>
      </div>
    </div>
  );
}
