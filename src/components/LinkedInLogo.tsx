import React from 'react';

interface LinkedInLogoProps {
  className?: string;
}

export const LinkedInLogo: React.FC<LinkedInLogoProps> = ({ className = 'w-6 h-6' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
    className={className}
  >
    <rect width="24" height="24" rx="4" fill="#0A66C2" />
    <path
      d="M7.52 9.45H4.97V17.65H7.52V9.45ZM6.24 8.33C7.06 8.33 7.72 7.67 7.72 6.85C7.72 6.04 7.06 5.38 6.24 5.38C5.43 5.38 4.77 6.04 4.77 6.85C4.77 7.67 5.43 8.33 6.24 8.33ZM18.62 13.15C18.62 10.93 17.44 9.25 15.19 9.25C13.99 9.25 13.18 9.91 12.85 10.53H12.81V9.45H10.36V17.65H12.91V13.59C12.91 12.52 13.11 11.49 14.44 11.49C15.75 11.49 15.77 12.71 15.77 13.66V17.65H18.32L18.62 13.15Z"
      fill="white"
    />
  </svg>
);
