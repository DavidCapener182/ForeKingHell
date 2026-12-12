import { BRAND_NAME } from "@/lib/brand";

export function TourFlag({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      aria-hidden="true"
      width="36"
      height="36"
      viewBox="0 0 40 40"
      fill="none"
    >
      <path d="M13 29 18 4l18 6-18 5" fill="currentColor" />
      <path d="M17 6 13 29" stroke="currentColor" strokeWidth="2.4" />
      <path
        d="M11 23C-5 29 3 37 17 35c14-2 29-16 16-18-4-1-8 0-12 1"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <circle cx="25" cy="24" r="3.2" fill="currentColor" />
    </svg>
  );
}

export function TourWordmark() {
  return (
    <>
      <TourFlag />
      <span>{BRAND_NAME}</span>
    </>
  );
}
