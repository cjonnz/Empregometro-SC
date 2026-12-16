import React from "react";

interface LogoProps {
  className?: string;
  idPrefix?: string;
}

export const Logo: React.FC<LogoProps> = ({
  className = "h-10 sm:h-12 w-auto",
  idPrefix = "hdr",
}) => {
  const gradientId = `neonGradient_${idPrefix}`;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 520 100"
      className={className}
      aria-label="Empregômetro"
    >
      <defs>
        <linearGradient id={gradientId} x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#6366F1" />
          <stop offset="50%" stopColor="#0EA5E9" />
          <stop offset="100%" stopColor="#10B981" />
        </linearGradient>
      </defs>

      {/* SÍMBOLO: O Arco de Ruptura */}
      <g transform="translate(15, 15)">
        <circle
          cx="35"
          cy="35"
          r="30"
          fill="none"
          className="stroke-slate-200 dark:stroke-slate-700"
          strokeWidth="8"
        />
        <path
          d="M 10 55 A 30 30 0 1 1 60 15"
          fill="none"
          stroke={`url(#${gradientId})`}
          strokeWidth="10"
          strokeLinecap="round"
        />
        <path d="M 45 25 L 78 -5 L 62 28 Z" fill="#10B981" />
        <circle cx="35" cy="35" r="8" className="fill-slate-900 dark:fill-slate-100" />
      </g>

      {/* TIPOGRAFIA */}
      <text
        x="115"
        y="65"
        fontFamily="'Outfit', 'Plus Jakarta Sans', -apple-system, sans-serif"
        fontSize="44"
        fontWeight="900"
        className="fill-slate-900 dark:fill-slate-50"
        letterSpacing="-1.2"
      >
        EMPREG<tspan className="fill-blue-600 dark:fill-blue-400">Ô</tspan>METRO
      </text>
    </svg>
  );
};
