/** Three screens of a video wall, one of them on. */
export function Brand() {
  return (
    <span className="flex items-center gap-2.5 font-semibold tracking-tight">
      <svg viewBox="0 0 24 20" className="h-5 w-6" aria-hidden="true">
        <rect x="0" y="0" width="24" height="11" rx="2" fill="currentColor" />
        <rect x="0" y="13" width="11" height="7" rx="1.5" fill="currentColor" opacity=".45" />
        <rect x="13" y="13" width="11" height="7" rx="1.5" fill="currentColor" opacity=".45" />
      </svg>
      Digital Signage
    </span>
  );
}
