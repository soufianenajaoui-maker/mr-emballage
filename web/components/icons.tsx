const svg = (d: React.ReactNode) => function Icon({ className = 'h-5 w-5' }: { className?: string }) {
  return <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}>{d}</svg>;
};

export const PhoneIcon = svg(<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" />);
export const MailIcon = svg(<><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></>);
export const SearchIcon = svg(<><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>);
export const BasketIcon = svg(<><path d="M5 10h14l-1.5 8a2 2 0 0 1-2 1.7h-7a2 2 0 0 1-2-1.7z" /><path d="m8 10 3-6m5 6-3-6M3 10h18M10 14v2m4-2v2" /></>);
export const BoxIcon = svg(<><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9z" /><path d="M4 7.5 12 12l8-4.5M12 12v9" /></>);
export const QuoteIcon = svg(<><path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8zv5h5M9 13h6m-6 4h6" /></>);

export function WhatsAppIcon({ className = 'h-7 w-7' }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" className={className}>
      <path d="M3 21l1.6-4.6A9 9 0 1 1 8 19.5z" />
      <path fill="currentColor" stroke="none" d="M9 7.5c.3 0 .6 0 .8.5l.9 2-.7 1c.8 1.700 2.100 2.900 3.800 3.600l.9-1 2 1c.3.2.2.9-.2 1.500-.6.800-2 1.200-3.200.800-3.300-1-6-4-6.300-6-.2-1.700 1.200-3.400 2-3.400z" />
    </svg>
  );
}
