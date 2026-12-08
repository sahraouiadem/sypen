// accent: the light blue is for dark backgrounds; pass a darker blue on white (WCAG AA)
export default function Logo({ className = "", accent = "#6fa4ff" }: { className?: string; accent?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`}>
      <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M5 21V8l7-5 7 5v13" /><path d="M9 21v-6h6v6" /><path d="M12 8v3" /><circle cx="12" cy="8" r="0.6" fill="currentColor" />
      </svg>
      <span className="text-[17px] font-semibold tracking-tight">Energy<span style={{ color: accent }}>Mind</span></span>
    </span>
  );
}
