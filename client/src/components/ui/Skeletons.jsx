import { Skeleton } from "./skeleton";
import { Card } from "./card";

export function ContainerCardSkeleton() {
  return (
    <Card className="p-4 space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Skeleton className="h-2.5 w-2.5 rounded-full" />
          <Skeleton className="h-4 w-28" />
        </div>
        <Skeleton className="h-5 w-16 rounded-full" />
      </div>
      <Skeleton className="h-3 w-40" />
      <div className="space-y-3 pt-1">
        <div className="space-y-1.5">
          <div className="flex justify-between">
            <Skeleton className="h-3 w-10" />
            <Skeleton className="h-3 w-8" />
          </div>
          <Skeleton className="h-8 w-full rounded" />
        </div>
        <div className="space-y-1.5">
          <div className="flex justify-between">
            <Skeleton className="h-3 w-12" />
            <Skeleton className="h-3 w-12" />
          </div>
          <Skeleton className="h-8 w-full rounded" />
        </div>
      </div>
      <div className="flex justify-between pt-3 border-t border-border/60">
        <Skeleton className="h-3 w-20" />
        <Skeleton className="h-3 w-16" />
      </div>
    </Card>
  );
}

export function TableRowSkeleton() {
  return (
    <tr className="border-b border-border/60">
      {["w-28", "w-16", "w-20", "w-16", "w-16", "w-24"].map((cls, i) => (
        <td key={i} className="px-6 py-4">
          <Skeleton className={`h-4 ${cls}`} />
        </td>
      ))}
      <td className="px-6 py-4">
        <Skeleton className="w-4 h-4 rounded" />
      </td>
    </tr>
  );
}
