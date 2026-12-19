export function PublisherAvatar({ name, src, size = "md" }: { name: string; src?: string | null; size?: "xs" | "sm" | "md" | "lg" | "xl" }) {
  const box = size === "xl" ? "size-32 text-4xl" : size === "lg" ? "size-24 text-3xl" : size === "sm" ? "size-10 text-sm" : size === "xs" ? "size-5 text-[9px]" : "size-14 text-lg";
  return (
    <span className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-green/10 font-display font-semibold text-green ${box}`}>
      {src ? <img src={src} alt="" className="size-full object-cover" /> : name.slice(0, 1).toUpperCase()}
    </span>
  );
}
