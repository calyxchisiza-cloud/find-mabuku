import { useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/_core/hooks/useAuth";
import { startLogin } from "@/const";
import { trpc } from "@/lib/trpc";
import type { LibraryItem } from "./catalog";

export function useBookActions() {
  const { user } = useAuth();
  const utils = trpc.useUtils();
  const keysQuery = trpc.library.saved.keys.useQuery(undefined, { enabled: Boolean(user), retry: false });
  const savedKeys = new Set(keysQuery.data ?? []);
  const [selected, setSelected] = useState<LibraryItem | null>(null);
  const [shareItem, setShareItem] = useState<LibraryItem | null>(null);

  const toggleSave = trpc.library.saved.toggle.useMutation({
    onSuccess: (result) => {
      void utils.library.saved.keys.invalidate();
      void utils.library.saved.list.invalidate();
      toast.success(result.saved ? "Saved to your dashboard" : "Removed from saved");
    },
    onError: (error) => toast.error(error.message),
  });

  const handleToggleSave = (item: LibraryItem) => {
    if (!user) {
      toast("Sign in to save resources to your dashboard.");
      try {
        startLogin();
      } catch {
        toast.error("Accounts are not configured on this preview yet.");
      }
      return;
    }
    toggleSave.mutate({ itemType: item.itemType, itemId: item.id });
  };

  return { savedKeys, handleToggleSave, selected, setSelected, shareItem, setShareItem };
}
