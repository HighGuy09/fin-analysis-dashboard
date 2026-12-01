function Pulse({ className }: { className?: string }) {
  return <div className={`animate-pulse bg-slate-800 rounded-xl ${className}`} />;
}

export default function SkeletonLoader() {
  return (
    <div className="space-y-4 p-6 max-w-7xl mx-auto">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-slate-900/50 border border-slate-800 rounded-2xl p-5">
          <Pulse className="h-4 w-48 mb-4" />
          <Pulse className="h-64 w-full" />
        </div>
        <div className="bg-slate-900/50 border border-slate-800 rounded-2xl p-5 space-y-4">
          <Pulse className="h-4 w-40" />
          <Pulse className="h-8 w-full" />
          <Pulse className="h-8 w-full" />
          <Pulse className="h-8 w-full" />
          <Pulse className="h-6 w-full" />
        </div>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="bg-slate-900/50 border border-slate-800 rounded-2xl p-4 space-y-2">
            <Pulse className="h-3 w-20" />
            <Pulse className="h-6 w-28" />
          </div>
        ))}
      </div>
    </div>
  );
}
