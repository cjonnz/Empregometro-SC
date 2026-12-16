import React from "react";
import { LucideIcon, SearchX, PlusCircle, RefreshCw } from "lucide-react";

interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon: Icon = SearchX,
  title,
  description,
  actionLabel,
  onAction,
  secondaryActionLabel,
  onSecondaryAction,
  className = "",
}) => {
  return (
    <div
      className={`p-10 sm:p-14 rounded-3xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-900/60 text-center flex flex-col items-center justify-center space-y-5 my-6 ${className}`}
      role="region"
      aria-label="Conteúdo não encontrado"
    >
      {/* Icon Badge */}
      <div className="w-16 h-16 rounded-2xl bg-blue-100/80 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 text-blue-600 dark:text-blue-400 flex items-center justify-center shadow-sm">
        <Icon className="w-8 h-8" aria-hidden="true" />
      </div>

      {/* Text Content */}
      <div className="space-y-2 max-w-lg mx-auto">
        <h3 className="font-extrabold text-xl sm:text-2xl text-slate-900 dark:text-slate-50">
          {title}
        </h3>
        <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
          {description}
        </p>
      </div>

      {/* Action Buttons */}
      {(actionLabel || secondaryActionLabel) && (
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3.5 pt-2 w-full sm:w-auto">
          {actionLabel && onAction && (
            <button
              onClick={onAction}
              className="w-full sm:w-auto px-6 h-[48px] rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-base shadow-md shadow-blue-600/20 active:scale-95 transition-all flex items-center justify-center gap-2 focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:outline-none cursor-pointer"
              aria-label={actionLabel}
            >
              <PlusCircle className="w-5 h-5" aria-hidden="true" />
              <span>{actionLabel}</span>
            </button>
          )}

          {secondaryActionLabel && onSecondaryAction && (
            <button
              onClick={onSecondaryAction}
              className="w-full sm:w-auto px-6 h-[48px] rounded-xl bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100 font-semibold text-base shadow-sm active:scale-95 transition-all flex items-center justify-center gap-2 focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:outline-none cursor-pointer"
              aria-label={secondaryActionLabel}
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              <span>{secondaryActionLabel}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
