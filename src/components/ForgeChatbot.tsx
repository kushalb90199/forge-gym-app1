import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Dumbbell, MessageCircle, Send, X } from 'lucide-react';
import { formatTime12 } from '../firebase';
import type { GymClassRecord, GymPlan, GymSettings, UserProfile } from '../firebase';

interface ChatMessage {
  id: string;
  role: 'bot' | 'user';
  text: string;
}

interface ForgeChatbotProps {
  isLight: boolean;
  settings: GymSettings;
  plans: GymPlan[];
  coaches: UserProfile[];
  classes: GymClassRecord[];
  liveInGymCount: number;
  memberCount: number;
}

const QUICK_QUESTIONS = [
  'Plans & Prices',
  'Timings',
  'Trainers',
  'How to Join',
  'Classes',
  'Payments',
  'Location',
  'Contact',
];

const OFF_TOPIC_PATTERNS: RegExp[] = [
  /\b(python|javascript|typescript|java|c\+\+|html|css|sql|react|coding|code|program|programming|algorithm|debug|compiler|github|api|software)\b/i,
  /\b(movie|movies|film|netflix|cinema|actor|actress|song|songs|music|lyrics|anime|series|celebrity|cricket|ipl|football|soccer|fifa)\b/i,
  /\b(president|prime minister|election|politics|political|government|parliament|minister|senate|democrat|republican|modi|biden|trump|war)\b/i,
  /\b(homework|essay|thesis|assignment|exam|math|algebra|calculus|geometry|trigonometry|equation|derivative|integral|physics|chemistry|biology|photosynthesis|history|geography|capital of)\b/i,
  /\b(weather|forecast|temperature|rain today|recipe|cook|cooking|biryani|pasta|pizza|joke|poem|story|novel|horoscope|astrology|bitcoin|crypto|stock market)\b/i,
  /^\s*\d+\s*[+\-*/x×÷]\s*\d+\s*\??\s*$/i,
];

function getReply(
  rawQuery: string,
  settings: GymSettings,
  plans: GymPlan[],
  coaches: UserProfile[],
  classes: GymClassRecord[],
  liveInGymCount: number,
  memberCount: number,
): string {
  const gymName = settings.gymName || 'FORGE';
  const offTopicReply = `Please ask relevant questions about ${gymName} gym, like plans, prices, trainers, or timings.`;
  const q = rawQuery.trim().toLowerCase();
  if (!q) return offTopicReply;

  if (
    OFF_TOPIC_PATTERNS.some(re => re.test(q)) &&
    !/\b(forge|gym|membership|trainer|coach|workout|hiit|yoga|boxing|deadlift|treadmill)\b/i.test(q)
  ) {
    return offTopicReply;
  }

  if (/^(hi|hello|hey|namaste|good morning|good afternoon|good evening|yo|hii+|sup)\b[.!]*$/i.test(q)) {
    return `Hello! Welcome to ${gymName}. Ask me about membership plans & prices, timings, coaches, classes, payments, location, or how to join.`;
  }
  if (/^(thanks|thank you|thx|ok|okay|cool|great|awesome|got it)\b[.!]*$/i.test(q)) {
    return `You're welcome! Let me know if you need anything else about ${gymName}.`;
  }
  if (/^(bye|goodbye|see you|exit)\b[.!]*$/i.test(q)) {
    return 'See you on the floor! Open chat anytime you have questions.';
  }

  // Specific coach lookup
  const matchedCoach = coaches.find(c => {
    const nm = (c.name || c.displayName || '').toLowerCase();
    return nm && (q.includes(nm) || q.includes(nm.split(' ')[0]));
  });
  if (matchedCoach) {
    const coachClasses = classes
      .filter(cls => cls.coachId === matchedCoach.uid)
      .map(cls => `${cls.name} (${cls.day}, ${formatTime12(cls.startTime)})`)
      .join(', ');
    return `${matchedCoach.name || matchedCoach.displayName}${matchedCoach.specialization ? ` — ${matchedCoach.specialization}` : ''}\n${matchedCoach.bio ? `• ${matchedCoach.bio}\n` : ''}• Classes: ${coachClasses || 'No classes assigned yet.'}`;
  }

  // Specific class lookup
  const matchedClass = classes.find(c => q.includes(c.name.toLowerCase()));
  if (matchedClass) {
    const left = Math.max(0, matchedClass.capacity - (matchedClass.bookedCount || 0));
    return `${matchedClass.name} (${matchedClass.type})\n• Coach: ${matchedClass.coachName || 'TBD'}\n• Day: ${matchedClass.day}\n• Time: ${formatTime12(matchedClass.startTime)} – ${formatTime12(matchedClass.endTime)}${matchedClass.room ? `\n• Room: ${matchedClass.room}` : ''}\n• Spots left: ${left}/${matchedClass.capacity}`;
  }

  // Plans & Prices
  if (/\b(plan|plans|price|prices|pricing|cost|fee|fees|rate|rates|rupee|rupees|rs|inr|₹|monthly|annual|yearly|membership|package|packages)\b/i.test(q)) {
    if (plans.length === 0) {
      return `No membership plans have been published yet in ${gymName}. Please check with the front desk once plans are added.`;
    }
    const list = plans
      .map(
        p =>
          `• ${p.name}: ₹${p.price.toLocaleString('en-IN')} (${p.durationMonths} ${p.durationMonths === 1 ? 'month' : 'months'})${p.description ? ` — ${p.description}` : ''}`,
      )
      .join('\n');
    return `${gymName} Membership Plans (live from database):\n${list}`;
  }

  // How to join
  if (/\b(join|joining|sign up|signup|register|enroll|enrol|start|activate|how to)\b/i.test(q)) {
    return `How to join ${gymName}:\n1. Open the Sign Up page and create a Client account with your name, email, and password.\n2. Your account starts as Pending Approval.\n3. The Owner, Admin, or Manager assigns your plan, expiry date, and coach to activate your membership.`;
  }

  // Payments
  if (/\b(pay|payment|payments|billing|card|upi|cash|receipt|due|dues|pending)\b/i.test(q)) {
    return `${gymName} records payments in INR across:\n• Cash\n• UPI\n• Card\n\nClients can view their paid total, pending due, and payment history inside their portal.`;
  }

  // Trainers / Coaches
  if (/\b(trainer|trainers|coach|coaches|instructor|instructors|staff|team|personal trainer|pt)\b/i.test(q)) {
    if (coaches.length === 0) {
      return `No coaches have been added to ${gymName} yet.`;
    }
    const list = coaches
      .map(
        c =>
          `• ${c.name || c.displayName}${c.specialization ? ` — ${c.specialization}` : ''}`,
      )
      .join('\n');
    return `${gymName} Coaches (${coaches.length} active):\n${list}`;
  }

  // Timings
  if (/\b(time|timing|timings|hour|hours|open|close|opening|closing|schedule|when|morning|evening|weekend|capacity|crowd|busy)\b/i.test(q)) {
    return `${gymName} Timings:\n• ${settings.timings || 'Timings have not been configured in Settings yet.'}\n• Currently checked in on floor: ${liveInGymCount} ${liveInGymCount === 1 ? 'member' : 'members'}.`;
  }

  // Classes
  if (/\b(class|classes|session|sessions|yoga|boxing|hiit|cardio|strength|mobility|crossfit|book|booking)\b/i.test(q)) {
    if (classes.length === 0) {
      return `No classes are scheduled at ${gymName} yet. Check back once staff publish the schedule.`;
    }
    const list = classes
      .slice(0, 6)
      .map(
        c =>
          `• ${c.name} (${c.day}, ${formatTime12(c.startTime)}–${formatTime12(c.endTime)}) — ${Math.max(0, c.capacity - (c.bookedCount || 0))} left`,
      )
      .join('\n');
    const extra = classes.length > 6 ? `\n+${classes.length - 6} more in the Classes tab.` : '';
    return `${gymName} Live Classes (${classes.length} total):\n${list}${extra}`;
  }

  // Location
  if (/\b(location|located|address|where|branch|city|area|directions|map)\b/i.test(q)) {
    return settings.address
      ? `${gymName} Address:\n${settings.address}`
      : `The gym address has not been set yet. The Owner or Admin can add it under Settings.`;
  }

  // Contact
  if (/\b(contact|phone|number|call|email|owner|manager|reach|support|help desk)\b/i.test(q)) {
    const parts: string[] = [];
    if (settings.phone) parts.push(`• Phone: ${settings.phone}`);
    if (settings.email) parts.push(`• Email: ${settings.email}`);
    if (settings.address) parts.push(`• Address: ${settings.address}`);
    if (parts.length === 0) {
      return `Contact details have not been added yet. The Owner or Admin can configure them under Settings.`;
    }
    return `Contact ${gymName}:\n${parts.join('\n')}`;
  }

  // General gym info
  if (/\b(forge|gym|about|info|information|details|members)\b/i.test(q)) {
    return `${gymName} — Live Overview\n• Registered clients: ${memberCount}\n• Active coaches: ${coaches.length}\n• Published plans: ${plans.length}\n• Scheduled classes: ${classes.length}\n• Checked in now: ${liveInGymCount}`;
  }

  return offTopicReply;
}

export function ForgeChatbot({
  isLight,
  settings,
  plans,
  coaches,
  classes,
  liveInGymCount,
  memberCount,
}: ForgeChatbotProps) {
  const gymName = settings.gymName || 'FORGE';
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [typing, setTyping] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'bot',
      text: `Hi! I'm the ${gymName} guide. Ask about live plans, prices (₹), timings, coaches, classes, location, contact info, or how to join.`,
    },
  ]);

  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const timerRef = useRef<number | null>(null);
  const nextIdRef = useRef(0);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTo({
        top: scrollRef.current.scrollHeight,
        behavior: 'smooth',
      });
    }
  }, [messages, typing, open]);

  useEffect(() => {
    if (open) {
      const id = window.setTimeout(() => inputRef.current?.focus(), 180);
      return () => window.clearTimeout(id);
    }
    return undefined;
  }, [open]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const sendMessage = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || typing) return;

    nextIdRef.current += 1;
    setMessages(prev => [
      ...prev,
      { id: `u-${nextIdRef.current}`, role: 'user', text: trimmed },
    ]);
    setInput('');
    setTyping(true);

    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      const reply = getReply(
        trimmed,
        settings,
        plans,
        coaches,
        classes,
        liveInGymCount,
        memberCount,
      );
      nextIdRef.current += 1;
      setMessages(prev => [
        ...prev,
        { id: `b-${nextIdRef.current}`, role: 'bot', text: reply },
      ]);
      setTyping(false);
      timerRef.current = null;
    }, 450);
  };

  return (
    <>
      <AnimatePresence>
        {open && (
          <motion.section
            role="dialog"
            aria-label={`${gymName} Gym Assistant`}
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.96 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="forge-chat-window fixed bottom-[148px] md:bottom-[90px] right-3 sm:right-6 left-3 sm:left-auto sm:w-[376px] z-[70] flex flex-col rounded-[24px] overflow-hidden border"
          >
            {/* Header */}
            <div className="forge-chat-header shrink-0 flex items-center gap-3 px-4 py-3.5 border-b">
              <div className="w-9 h-9 rounded-xl bg-[#C6FF3E] grid place-items-center shrink-0">
                <Dumbbell className="w-[18px] h-[18px] text-black" strokeWidth={2.6} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-display text-lg leading-none tracking-wide truncate">
                  {gymName.toUpperCase()}
                  <span className="text-[#C6FF3E]">.</span> HELP
                </p>
                <p className="text-[11px] text-zinc-500 font-semibold flex items-center gap-1.5 mt-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-lime-400 animate-pulse" />
                  Live gym data · Plans, coaches &amp; classes
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close chat"
                className="forge-chat-close shrink-0 w-8 h-8 rounded-xl grid place-items-center border transition"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Messages */}
            <div
              ref={scrollRef}
              className="forge-chat-body flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 py-4 space-y-3"
            >
              {messages.map(msg => (
                <motion.div
                  key={msg.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[86%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed whitespace-pre-line ${
                      msg.role === 'user'
                        ? 'forge-chat-bubble-user rounded-br-md font-semibold'
                        : 'forge-chat-bubble-bot rounded-bl-md border'
                    }`}
                  >
                    {msg.text}
                  </div>
                </motion.div>
              ))}

              {typing && (
                <motion.div
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="flex justify-start"
                >
                  <div
                    aria-label="Typing"
                    className="forge-chat-bubble-bot border rounded-2xl rounded-bl-md px-4 py-3 flex items-center gap-1.5"
                  >
                    <span className="forge-typing-dot" style={{ animationDelay: '0ms' }} />
                    <span className="forge-typing-dot" style={{ animationDelay: '150ms' }} />
                    <span className="forge-typing-dot" style={{ animationDelay: '300ms' }} />
                  </div>
                </motion.div>
              )}
            </div>

            {/* Quick question chips */}
            <div className="forge-chat-chips shrink-0 px-3 pt-2.5 pb-2 border-t flex gap-1.5 overflow-x-auto no-scrollbar">
              {QUICK_QUESTIONS.map(label => (
                <button
                  key={label}
                  type="button"
                  disabled={typing}
                  onClick={() => sendMessage(label)}
                  className="forge-chat-chip shrink-0 px-3 py-1.5 rounded-full text-[11px] font-bold border whitespace-nowrap transition disabled:opacity-50"
                >
                  {label}
                </button>
              ))}
            </div>

            {/* Input bar */}
            <form
              onSubmit={e => {
                e.preventDefault();
                sendMessage(input);
              }}
              className="forge-chat-footer shrink-0 px-3 pb-3 pt-1.5 flex items-center gap-2"
            >
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={e => setInput(e.target.value)}
                placeholder="Ask about plans, timings, coaches…"
                className="forge-chat-input flex-1 min-w-0 rounded-xl px-3.5 py-2.5 text-[13px] border transition"
              />
              <button
                type="submit"
                disabled={!input.trim() || typing}
                aria-label="Send message"
                className="w-10 h-10 shrink-0 rounded-xl bg-[#C6FF3E] text-black grid place-items-center hover:bg-[#D4FF6B] disabled:opacity-40 disabled:cursor-not-allowed transition"
              >
                <Send className="w-4 h-4" strokeWidth={2.5} />
              </button>
            </form>
          </motion.section>
        )}
      </AnimatePresence>

      <motion.button
        type="button"
        onClick={() => setOpen(o => !o)}
        aria-label={open ? 'Close gym chat' : 'Open gym chat'}
        whileHover={{ scale: 1.06 }}
        whileTap={{ scale: 0.94 }}
        className={`forge-chat-fab fixed bottom-[82px] md:bottom-6 right-4 md:right-6 z-[71] w-14 h-14 rounded-2xl bg-[#C6FF3E] text-black grid place-items-center ${
          isLight ? 'forge-chat-fab-light' : ''
        }`}
      >
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={open ? 'close' : 'open'}
            initial={{ rotate: -40, opacity: 0, scale: 0.8 }}
            animate={{ rotate: 0, opacity: 1, scale: 1 }}
            exit={{ rotate: 40, opacity: 0, scale: 0.8 }}
            transition={{ duration: 0.16 }}
            className="grid place-items-center"
          >
            {open ? (
              <X className="w-6 h-6" strokeWidth={2.6} />
            ) : (
              <MessageCircle className="w-6 h-6" strokeWidth={2.5} />
            )}
          </motion.span>
        </AnimatePresence>
      </motion.button>
    </>
  );
}
