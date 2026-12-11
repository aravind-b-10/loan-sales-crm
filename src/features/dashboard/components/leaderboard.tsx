import { Medal, Trophy } from "lucide-react";
import { TargetMeter } from "@/components/charts/target-meter";
import { EmptyState } from "@/components/shared/empty-state";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { initials, pct } from "@/lib/format";
import { cn } from "@/lib/utils";

type Row = { id: string; rank: number; name: string; calls: number; target: number; connected: number; interested: number; conversionsMonth: number };

const MEDAL = [
  "text-amber-500 bg-amber-500/12 ring-amber-500/30",
  "text-slate-500 bg-slate-400/15 ring-slate-400/35 dark:text-slate-300",
  "text-orange-700 bg-orange-600/12 ring-orange-600/30 dark:text-orange-400",
];
const MEDAL_NAME = ["Gold", "Silver", "Bronze"];

function RankBadge({ rank, active }: { rank: number; active: boolean }) {
  if (rank <= 3 && active) {
    return (
      <span className={cn("grid size-8 place-items-center rounded-full ring-1 ring-inset", MEDAL[rank - 1])} title={`${MEDAL_NAME[rank - 1]} — rank ${rank}`}>
        <Medal className="size-4" aria-hidden />
        <span className="sr-only">Rank {rank}</span>
      </span>
    );
  }
  return <span className="grid size-8 place-items-center text-sm font-medium text-muted-foreground tabular-nums">{rank}</span>;
}

export function Leaderboard({ rows }: { rows: Row[] }) {
  if (rows.length === 0) return <EmptyState icon={Trophy} title="No active staff" description="Add staff members to see the leaderboard." className="m-5" />;
  const anyCalls = rows.some((r) => r.calls > 0);
  return (
    <Table>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead className="w-14 pl-5">Rank</TableHead>
          <TableHead>Staff</TableHead>
          <TableHead className="min-w-48">Calls / target</TableHead>
          <TableHead className="text-right">Connected</TableHead>
          <TableHead className="text-right">Interested</TableHead>
          <TableHead className="pr-5 text-right" title="Applications created this month">Conversions (month)</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((r) => (
          <TableRow key={r.id}>
            <TableCell className="pl-5"><RankBadge rank={r.rank} active={anyCalls && r.calls > 0} /></TableCell>
            <TableCell>
              <div className="flex items-center gap-2.5">
                <Avatar className="size-8"><AvatarFallback className="text-xs">{initials(r.name)}</AvatarFallback></Avatar>
                <span className="font-medium">{r.name}</span>
              </div>
            </TableCell>
            <TableCell><TargetMeter value={r.calls} target={r.target} /></TableCell>
            <TableCell className="text-right tabular-nums">
              {r.connected}
              <span className="ml-1 text-xs text-muted-foreground">({pct(r.connected, r.calls)}%)</span>
            </TableCell>
            <TableCell className="text-right tabular-nums">{r.interested}</TableCell>
            <TableCell className="pr-5 text-right tabular-nums">{r.conversionsMonth}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
