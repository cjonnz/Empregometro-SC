import React from "react";

export const SkeletonBlock: React.FC<{ className?: string }> = ({ className = "" }) => {
  return <div className={`animate-pulse bg-slate-200 dark:bg-slate-800 rounded-lg ${className}`} />;
};

export const CompanyCardSkeleton: React.FC = () => {
  return (
    <div className="flex flex-col justify-between p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
      <div className="flex items-start gap-3">
        <SkeletonBlock className="w-12 h-12 rounded-xl shrink-0" />
        <div className="space-y-2 flex-1">
          <SkeletonBlock className="h-5 w-40" />
          <SkeletonBlock className="h-4 w-28" />
        </div>
      </div>
      <SkeletonBlock className="h-14 w-full rounded-xl" />
      <div className="space-y-2">
        <SkeletonBlock className="h-4 w-full" />
        <SkeletonBlock className="h-4 w-4/5" />
      </div>
      <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
        <SkeletonBlock className="h-4 w-32" />
        <SkeletonBlock className="w-5 h-5" />
      </div>
    </div>
  );
};

export const ReviewCardSkeleton: React.FC = () => {
  return (
    <div className="p-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
      <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <SkeletonBlock className="w-11 h-11 rounded-xl shrink-0" />
          <div className="space-y-2">
            <SkeletonBlock className="h-4 w-36" />
            <SkeletonBlock className="h-3 w-48" />
          </div>
        </div>
        <SkeletonBlock className="h-10 w-24 rounded-xl" />
      </div>
      <SkeletonBlock className="h-5 w-3/4" />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <SkeletonBlock className="h-24 rounded-xl" />
        <SkeletonBlock className="h-24 rounded-xl" />
      </div>
    </div>
  );
};

export const CompanyDetailSkeleton: React.FC = () => {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8">
      <SkeletonBlock className="h-5 w-44" />
      <div className="p-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-start gap-4">
            <SkeletonBlock className="w-16 h-16 rounded-xl shrink-0" />
            <div className="space-y-3">
              <SkeletonBlock className="h-7 w-64" />
              <SkeletonBlock className="h-4 w-48" />
            </div>
          </div>
          <SkeletonBlock className="h-24 w-48 rounded-xl" />
        </div>
      </div>
      <ReviewCardSkeleton />
    </div>
  );
};

export const CompanyGridSkeleton: React.FC<{ count?: number }> = ({ count = 6 }) => {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
      {[...Array(count)].map((_, i) => (
        <CompanyCardSkeleton key={i} />
      ))}
    </div>
  );
};

export const ExplorePageSkeleton: React.FC = () => {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      <SkeletonBlock className="h-44 w-full rounded-2xl" />
      <CompanyGridSkeleton count={6} />
    </div>
  );
};

export const HomePageSkeleton: React.FC = () => {
  return (
    <div className="space-y-12 pb-12">
      <div className="pt-10 pb-12 px-4 max-w-4xl mx-auto space-y-6">
        <SkeletonBlock className="h-10 w-3/4 mx-auto" />
        <SkeletonBlock className="h-6 w-2/3 mx-auto" />
        <SkeletonBlock className="h-20 w-full rounded-2xl" />
      </div>
      <div className="max-w-7xl mx-auto px-4 space-y-6">
        <SkeletonBlock className="h-7 w-56" />
        <CompanyGridSkeleton count={3} />
      </div>
    </div>
  );
};
