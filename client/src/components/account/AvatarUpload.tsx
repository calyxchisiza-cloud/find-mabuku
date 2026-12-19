import { useRef, useState } from "react";
import { Camera, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { trpc } from "@/lib/trpc";

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error("Could not read picture"));
    reader.readAsDataURL(file);
  });
}

export function AvatarUpload({ name, avatarUrl }: { name?: string | null; avatarUrl?: string | null }) {
  const utils = trpc.useUtils();
  const fileRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const upload = trpc.profile.uploadAvatar.useMutation({
    onSuccess: (result) => {
      setPreview(result.avatarUrl);
      toast.success("Profile picture updated");
      void utils.auth.me.invalidate();
    },
    onError: (error) => toast.error(error.message),
  });
  const shown = preview ?? avatarUrl ?? null;
  const initial = (name ?? "M").slice(0, 1).toUpperCase();

  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        onClick={() => fileRef.current?.click()}
        className="relative flex size-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-green/10 font-display text-xl font-semibold text-green"
        aria-label="Upload profile picture"
      >
        {shown ? <img src={shown} alt="" className="size-full object-cover" /> : initial}
        <span className="absolute inset-x-0 bottom-0 flex justify-center bg-ink/55 py-0.5 text-white"><Camera size={11} /></span>
      </button>
      <div>
        <p className="text-sm font-semibold text-ink">Profile picture</p>
        <p className="text-xs text-muted">JPG, PNG or WebP, up to 2 MB. This photo appears on your publisher profile.</p>
        <Button type="button" variant="outline" size="sm" className="mt-2" disabled={upload.isPending} onClick={() => fileRef.current?.click()}>
          {upload.isPending ? <Loader2 size={14} className="animate-spin" /> : <Camera size={14} />} Upload picture
        </Button>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={async (event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (!file) return;
          if (file.size > 2 * 1024 * 1024) {
            toast.error("Profile pictures must be 2 MB or smaller.");
            return;
          }
          const dataUrl = await readFileAsDataUrl(file);
          await upload.mutateAsync({ fileBase64: dataUrl.split(",")[1] ?? "" });
        }}
      />
    </div>
  );
}
