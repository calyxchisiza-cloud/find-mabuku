export function PublisherAvatar({
  name,
  src,
  size = "md",
  shape = "circle",
  fit = "cover",
}: {
  name: string;
  src?: string | null;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  shape?: "circle" | "square";
  fit?: "cover" | "contain";
}) {
  const box = size === "xl" ? "size-28 text-3xl sm:size-32" : size === "lg" ? "size-20 text-2xl" : size === "sm" ? "size-10 text-sm" : size === "xs" ? "size-5 text-[9px]" : "size-14 text-lg";
  const radius = shape === "square" ? "rounded-xl" : "rounded-full";
  const imageFit = fit === "contain" ? "object-contain" : "object-cover";
  return (
    <span className={`inline-flex shrink-0 items-center justify-center overflow-hidden bg-green/10 font-display font-semibold text-green ${radius} ${box}`}>
      {src ? <img src={src} alt="" className={`size-full ${imageFit}`} /> : name.slice(0, 1).toUpperCase()}
    </span>
  );
}
