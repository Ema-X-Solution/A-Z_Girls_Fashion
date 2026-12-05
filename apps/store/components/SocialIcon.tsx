// One stroke icon per contact-link kind; a plain link icon for custom entries.
export function SocialIcon({ kind, className = "h-5 w-5" }: { kind: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      {kind === "facebook" && <path d="M14.5 8.5h2.2V5.4h-2.6c-2.3 0-3.6 1.4-3.6 3.7v1.7H8.2v3.1h2.3V21h3.4v-7.1h2.4l.4-3.1h-2.8V9.5c0-.7.2-1 .9-1Z" />}
      {kind === "whatsapp" && <path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 9 9 0 0 1-3.9-.9L3 20.5l1.6-4.9A8.4 8.4 0 0 1 3.6 11.5 8.4 8.4 0 0 1 12 3.1a8.4 8.4 0 0 1 9 8.4Z" />}
      {kind === "instagram" && (
        <>
          <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
          <circle cx="12" cy="12" r="4" />
          <path d="M17.2 6.9h.01" />
        </>
      )}
      {kind === "tiktok" && <path d="M14 4v9.2a2.9 2.9 0 1 1-2.3-2.8M14 4c.4 2 1.7 3.3 3.7 3.5" />}
      {kind === "youtube" && (
        <>
          <rect x="2.5" y="6" width="19" height="12" rx="4" />
          <path d="m10.5 9.5 5 2.5-5 2.5v-5Z" />
        </>
      )}
      {kind === "x" && <path d="M5 5l14 14M19 5 5 19" />}
      {kind === "snapchat" && <path d="M12 3.5c2.4 0 3.9 1.7 3.9 4 0 1.2-.2 2.2-.4 3 .8.3 1.5.1 1.9-.3.7.6.2 1.6-.9 2 .9.5 2 .7 2.4 1.1.5.5-.2 1.2-1.7 1.5-1 .2-1.3.6-1.6 1.1-.4.7-1 .6-1.8.4-.7-.2-1.4-.3-1.8.3-.4.5-1.2.5-1.6 0-.4-.6-1.1-.5-1.8-.3-.8.2-1.4.3-1.8-.4-.3-.5-.6-.9-1.6-1.1-1.5-.3-2.2-1-1.7-1.5.4-.4 1.5-.6 2.4-1.1-1.1-.4-1.6-1.4-.9-2 .4.4 1.1.6 1.9.3-.2-.8-.4-1.8-.4-3 0-2.3 1.5-4 3.9-4Z" />}
      {kind === "linkedin" && (
        <>
          <rect x="3.5" y="3.5" width="17" height="17" rx="3" />
          <path d="M7.5 10v7M7.5 7.2v.01M11.5 17v-4a2.5 2.5 0 0 1 5 0v4" />
        </>
      )}
      {kind === "threads" && (
        <path d="M15.5 9.2c-.7-1-1.9-1.6-3.3-1.6-2.6 0-4.2 1.6-4.2 4.4s1.7 4.4 4.2 4.4c2.1 0 3.4-1.1 3.4-2.7 0-1.4-1-2.3-2.8-2.3-1.2 0-2.2.5-2.7 1.3" />
      )}
      {kind === "pinterest" && (
        <>
          <circle cx="12" cy="12" r="8.5" />
          <path d="M10.2 18.6 12.6 9M9.6 12.6c-.2-.5-.3-1-.3-1.5 0-1.7 1.3-3 3.1-3s2.9 1.1 2.9 2.8c0 2-1.1 3.5-2.6 3.5-.8 0-1.4-.6-1.2-1.4" />
        </>
      )}
      {!["facebook", "whatsapp", "instagram", "tiktok", "youtube", "x", "snapchat", "linkedin", "threads", "pinterest"].includes(kind) && (
        <>
          <path d="M10 13.5a4 4 0 0 0 5.7 0l2.3-2.3a4 4 0 0 0-5.7-5.7L11 6.8" />
          <path d="M14 10.5a4 4 0 0 0-5.7 0L6 12.8a4 4 0 0 0 5.7 5.7l1.3-1.3" />
        </>
      )}
    </svg>
  );
}
