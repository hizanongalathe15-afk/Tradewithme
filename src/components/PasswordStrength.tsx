import { Check, X } from 'lucide-react';
import { PASSWORD_RULES, scorePassword, type StrengthLevel } from '../lib/password';

const STRENGTH_META: Record<StrengthLevel, { label: string; bar: string; text: string }> = {
  empty: { label: '', bar: 'bg-slate-200', text: 'text-slate-500' },
  weak: { label: 'Weak', bar: 'bg-rose-500', text: 'text-rose-500' },
  fair: { label: 'Fair', bar: 'bg-amber-500', text: 'text-amber-500' },
  good: { label: 'Good', bar: 'bg-emerald-500', text: 'text-emerald-500' },
  strong: { label: 'Strong', bar: 'bg-violet-500', text: 'text-violet-500' },
};

export default function PasswordStrength({ password }: { password: string }) {
  const { level, passed, total } = scorePassword(password);
  const meta = STRENGTH_META[level];
  if (!password) return null;
  return (
    <div className="mt-2 space-y-2">
      <div className="flex items-center justify-between gap-3">
        <div className="flex h-1.5 flex-1 gap-1 overflow-hidden rounded-full">
          {Array.from({ length: total }).map((_, i) => (
            <div
              key={i}
              className={`h-full flex-1 rounded-full transition-colors duration-300 ${
                i < passed ? meta.bar : 'bg-black/10 dark:bg-white/10'
              }`}
            />
          ))}
        </div>
        <span className={`text-xs font-medium ${meta.text}`}>{meta.label}</span>
      </div>
      <ul className="grid gap-1 sm:grid-cols-2">
        {PASSWORD_RULES.map((rule) => {
          const ok = rule.test(password);
          return (
            <li
              key={rule.id}
              className={`flex items-center gap-1.5 text-[11px] ${
                ok ? 'text-emerald-600' : 'text-slate-500'
              }`}
            >
              {ok ? <Check className="h-3 w-3 shrink-0" /> : <X className="h-3 w-3 shrink-0" />}
              {rule.label}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
