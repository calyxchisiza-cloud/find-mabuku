export function PublisherAvatar({ name, src, size = "md" }: { name: string; src?: string | null; size?: "xs" | "sm" | "md" | "lg" }) {
  const box = size === "lg" ? "size-20 text-2xl" : size === "sm" ? "size-10 text-sm" : size === "xs" ? "size-5 text-[9px]" : "size-14 text-lg";
  return (
    <span className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-green/10 font-display font-semibold text-green ${box}`}>
      {src ? <img src={src} alt="" className="size-full object-cover" /> : name.slice(0, 1).toUpperCase()}
    </span>
  );
}
