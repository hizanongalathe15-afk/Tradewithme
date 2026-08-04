/**
 * Reusable animated TradeWithMe logo.
 * Uses the high-res brand mark in a circular frame.
 */
export default function Logo({ size = 52 }: { size?: number }) {
  const inner = Math.round(size * 0.92);
  return (
    <div
      className="tl-brand-mark relative grid place-items-center overflow-hidden rounded-full border border-[color:var(--primary)]/20 bg-[color:var(--card)] shadow-[0_0_40px_rgba(34,211,238,0.16)]"
      style={{ width: size, height: size }}
      aria-label="TradeWithMe logo"
    >
      <img
        src="/android-chrome-512x512.png"
        alt="TradeWithMe logo"
        className="block rounded-full object-cover"
        width={inner}
        height={inner}
        style={{ width: inner, height: inner }}
        decoding="async"
      />
    </div>
  );
}
