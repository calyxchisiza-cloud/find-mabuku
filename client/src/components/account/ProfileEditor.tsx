import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { trpc } from "@/lib/trpc";

export function ProfileEditor({ name, bio }: { name: string; bio: string }) {
  const utils = trpc.useUtils();
  const [nextName, setNextName] = useState(name);
  const [nextBio, setNextBio] = useState(bio);
  const updateProfile = trpc.dashboard.updateProfile.useMutation({
    onSuccess: () => {
      toast.success("Profile saved");
      void utils.auth.me.invalidate();
      void utils.publishers.profile.invalidate();
    },
    onError: (error) => toast.error(error.message),
  });

  useEffect(() => { setNextName(name); }, [name]);
  useEffect(() => { setNextBio(bio); }, [bio]);

  const unchanged = nextName.trim() === name.trim() && nextBio.trim() === bio.trim();

  return (
    <form
      className="mt-5 space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (!nextName.trim()) {
          toast.error("Add the name people should see.");
          return;
        }
        updateProfile.mutate({ name: nextName.trim(), bio: nextBio.trim() || null });
      }}
    >
      <label className="field-label">Display name<input value={nextName} onChange={(event) => setNextName(event.target.value)} maxLength={120} placeholder="e.g. Chisomo Banda" /></label>
      <label className="field-label">Bio <span className="font-normal text-muted">(optional)</span>
        <textarea
          className="mt-1.5 min-h-24 w-full rounded-xl border border-border bg-white px-3 py-2 text-sm text-ink outline-none focus:border-green"
          value={nextBio}
          onChange={(event) => setNextBio(event.target.value)}
          maxLength={500}
          placeholder="A short introduction for your publisher profile"
        />
      </label>
      <p className="text-xs text-muted">{nextBio.trim().length}/500</p>
      <Button type="submit" size="sm" disabled={updateProfile.isPending || !nextName.trim() || unchanged} className="bg-green text-white hover:bg-green/90">
        {updateProfile.isPending ? <Loader2 size={14} className="animate-spin" /> : null} Save profile
      </Button>
    </form>
  );
}
