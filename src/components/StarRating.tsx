import React, { useState } from "react";
import { Star } from "lucide-react";

interface StarRatingProps {
  rating: number; // 0 to 5
  maxStars?: number;
  size?: "sm" | "md" | "lg";
  interactive?: boolean;
  allowZero?: boolean;
  onChange?: (rating: number) => void;
  showValue?: boolean;
}

export const StarRating: React.FC<StarRatingProps> = ({
  rating,
  maxStars = 5,
  size = "md",
  interactive = false,
  allowZero = false,
  onChange,
  showValue = false,
}) => {
  const [hoverRating, setHoverRating] = useState<number | null>(null);

  const displayRating = hoverRating !== null ? hoverRating : rating;

  const sizeClasses = {
    sm: "w-3.5 h-3.5",
    md: "w-4 h-4",
    lg: "w-6 h-6",
  };

  return (
    <div className="flex items-center gap-1.5">
      <div
        className="flex items-center gap-0.5"
        role={interactive ? "radiogroup" : "img"}
        aria-label={!interactive ? `Nota ${rating.toFixed(1)} de ${maxStars}` : undefined}
      >
        {interactive && allowZero && (
          <button
            type="button"
            onClick={() => onChange && onChange(0)}
            onMouseEnter={() => setHoverRating(0)}
            onMouseLeave={() => setHoverRating(null)}
            aria-label={`0 de ${maxStars} estrelas`}
            aria-pressed={rating === 0}
            className={`mr-1 px-1.5 py-0.5 rounded-md border text-[11px] font-extrabold tabular-nums transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              displayRating === 0
                ? "bg-rose-600 text-white border-rose-600"
                : "bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700"
            }`}
          >
            0
          </button>
        )}
        {Array.from({ length: maxStars }).map((_, index) => {
          const starValue = index + 1;
          const isFilled = displayRating >= starValue;
          const isHalf = !isFilled && displayRating > index && displayRating < starValue;

          return (
            <button
              key={index}
              type={interactive ? "button" : undefined}
              disabled={!interactive}
              onClick={() => interactive && onChange && onChange(starValue)}
              onMouseEnter={() => interactive && setHoverRating(starValue)}
              onMouseLeave={() => interactive && setHoverRating(null)}
              className={`transition-transform duration-150 ${
                interactive
                  ? "cursor-pointer hover:scale-110 focus:outline-none focus:ring-1 focus:ring-blue-500 rounded-xs"
                  : "cursor-default"
              }`}
              aria-label={interactive ? `${starValue} de ${maxStars} estrelas` : undefined}
            >
              {isHalf ? (
                <span
                  className={`relative inline-flex items-center justify-center shrink-0 ${sizeClasses[size]}`}
                  data-half-star="true"
                >
                  <Star
                    className={`${sizeClasses[size]} fill-slate-200 dark:fill-slate-700 text-slate-300 dark:text-slate-600`}
                  />
                  <span className="absolute inset-y-0 left-0 w-1/2 overflow-hidden pointer-events-none">
                    <Star
                      className={`${sizeClasses[size]} fill-amber-400 text-amber-500 shrink-0`}
                    />
                  </span>
                </span>
              ) : (
                <Star
                  className={`${sizeClasses[size]} ${
                    isFilled
                      ? "fill-amber-400 text-amber-500"
                      : "fill-slate-200 dark:fill-slate-700 text-slate-300 dark:text-slate-600"
                  }`}
                />
              )}
            </button>
          );
        })}
      </div>
      {showValue && (
        <span
          className={`font-bold text-sm ml-0.5 tabular-nums ${
            rating === 0 && allowZero
              ? "text-rose-700 dark:text-rose-400"
              : "text-amber-700 dark:text-amber-400"
          }`}
        >
          {rating > 0 || allowZero ? rating.toFixed(1) : "N/A"}
        </span>
      )}
    </div>
  );
};
