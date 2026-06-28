export function ContainerCardSkeleton() {
  return (
    <div className="card p-4 animate-pulse">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-white/10" />
          <div className="h-3.5 w-28 bg-white/10 rounded" />
        </div>
        <div className="h-5 w-16 bg-white/10 rounded-full" />
      </div>
      <div className="h-2.5 w-40 bg-white/[0.06] rounded mb-4" />
      <div className="space-y-3">
        <div>
          <div className="flex justify-between mb-1.5">
            <div className="h-2.5 w-8 bg-white/[0.06] rounded" />
            <div className="h-2.5 w-8 bg-white/[0.06] rounded" />
          </div>
          <div className="h-1 bg-white/[0.06] rounded-full" />
        </div>
        <div>
          <div className="flex justify-between mb-1.5">
            <div className="h-2.5 w-12 bg-white/[0.06] rounded" />
            <div className="h-2.5 w-16 bg-white/[0.06] rounded" />
          </div>
          <div className="h-1 bg-white/[0.06] rounded-full" />
        </div>
      </div>
      <div className="flex justify-between mt-3 pt-3 border-t border-white/[0.04]">
        <div className="h-2.5 w-20 bg-white/[0.06] rounded" />
        <div className="h-2.5 w-16 bg-white/[0.06] rounded" />
      </div>
    </div>
  );
}

export function TableRowSkeleton() {
  return (
    <tr className="border-b border-white/[0.04] animate-pulse">
      {[28, 16, 20, 16, 16, 24].map((w, i) => (
        <td key={i} className="px-6 py-3.5">
          <div className={`h-3 w-${w} bg-white/[0.06] rounded`} />
        </td>
      ))}
      <td className="px-6 py-3.5">
        <div className="w-3.5 h-3.5 bg-white/[0.06] rounded" />
      </td>
    </tr>
  );
}
