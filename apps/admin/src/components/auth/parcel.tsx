import { ChartNoAxesCombined, Check, ShoppingBag } from 'lucide-react';
export function Parcel() {
  return (
    <div className="parcel" aria-hidden="true">
      <svg aria-hidden="true" viewBox="0 0 480 410" width="100%" fill="none">
        <defs>
          <linearGradient id="paper" x2="0.3" y2="1">
            <stop stopColor="var(--paper)" />
            <stop offset="1" stopColor="var(--fold)" />
          </linearGradient>
          <linearGradient id="edge" x2="0.9" y2="1">
            <stop stopColor="var(--fold)" />
            <stop offset="1" stopColor="var(--edge)" />
          </linearGradient>
        </defs>
        <g stroke="currentColor" opacity=".32">
          <circle cx="240" cy="204" r="189" strokeDasharray="4 7" />
          <circle cx="240" cy="204" r="159" opacity=".4" />
          <path d="M36 221c-85 114 320 134 416-29 31-53-10-90-73-91" strokeWidth="1.5" />
        </g>
        <g transform="translate(0 -6)" strokeLinejoin="round">
          <path d="M95 143 236 74 385 139 241 217Z" fill="var(--paper)" />
          <path d="M95 143 241 217V365L95 285Z" fill="url(#paper)" />
          <path d="M241 217 385 139V284L241 365Z" fill="url(#edge)" />
          <path d="M151 116 180 101 330 169 302 184Z" fill="var(--tape)" />
          <path d="M302 184 330 169V220L324 219 317 227 309 226 302 235Z" fill="var(--primary)" />
          <g transform="matrix(1 .52 0 1 136 214) scale(1.55)" fill="var(--primary)">
            <path d="M4 32V12a6 6 0 0 1 10-4l12 12V8a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v20a6 6 0 0 1-10 4L14 20v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2Z" />
          </g>
          <g transform="matrix(1 -.54 0 1 310 272)">
            <rect width="54" height="34" rx="2" fill="var(--paper)" />
            <path
              stroke="var(--secondary)"
              strokeDasharray="1 3 2 1 4 3 1 1"
              strokeWidth="16"
              d="M6 14h42"
            />
            <path stroke="var(--secondary)" d="M6 27h27" />
          </g>
        </g>
        <path
          fill="currentColor"
          d="m91 70 3 10 10 3-10 3-3 10-3-10-10-3 10-3Zm308 247 3 9 9 3-9 3-3 9-3-9-9-3 9-3ZM293 36l2 6 6 2-6 2-2 6-2-6-6-2 6-2Z"
        />
      </svg>
      <span>
        <ShoppingBag />
      </span>
      <span>
        <ChartNoAxesCombined />
      </span>
      <span>
        <Check strokeWidth={3} />
      </span>
    </div>
  );
}
