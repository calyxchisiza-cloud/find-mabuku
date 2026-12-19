import { ArrowUpRight } from "lucide-react";
import { Link } from "wouter";
import { publisherCardHref, type PublisherCard } from "@/components/library/catalog";
import { PublisherAvatar } from "@/components/library/PublisherAvatar";

function compact(value: number) {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1).replace(/\.0$/, "")}m`;
  if (value >= 1000) return `${(value / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  return String(value);
}

export function PublisherDirectoryCard({
  publisher,
  rank,
  actionLabel,
}: {
  publisher: PublisherCard;
  rank?: number;
  actionLabel: string;
}) {
  return (
    <Link href={publisherCardHref(publisher)} className="rounded-2xl border border-border bg-white p-5 transition hover:border-green/40">
      <div className="flex items-center gap-3">
        <PublisherAvatar name={publisher.name} src={publisher.avatarUrl} size="xl" shape="square" fit="contain" />
        <div className="min-w-0">
          <p className="font-display text-xl font-semibold leading-tight text-ink">{publisher.name}</p>
          <p className="mt-1 text-[10px] leading-4 text-muted">
            {rank ? `#${rank} · ` : ""}{publisher.itemCount} {publisher.itemCount === 1 ? "title" : "titles"} · {compact(publisher.views)} views · {compact(publisher.downloads)} downloads{publisher.sales ? ` · ${compact(publisher.sales)} sales` : ""}
          </p>
        </div>
      </div>
      <p className="mt-3 inline-flex items-center gap-1 text-[11px] font-semibold text-green">{actionLabel} <ArrowUpRight size={11} /></p>
    </Link>
  );
}
