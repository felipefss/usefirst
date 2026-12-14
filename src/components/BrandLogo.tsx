interface BrandLogoProps {
  className?: string;
}

export function BrandLogo({ className = 'w-6 h-6' }: BrandLogoProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 32 32"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="1"
        y="1"
        width="30"
        height="30"
        rx="7"
        fill="#0F172A"
        stroke="#334155"
        strokeWidth="1"
      />
      <rect x="7" y="8" width="11.5" height="3.8" rx="1.9" fill="#F59E0B" />
      <path
        d="M21.2 7.7L24.8 9.9L21.2 12.1"
        stroke="#F59E0B"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="7" y="14.1" width="18" height="3.8" rx="1.9" fill="#F8FAFC" />
      <rect x="7" y="20.2" width="18" height="3.8" rx="1.9" fill="#94A3B8" />
    </svg>
  );
}
