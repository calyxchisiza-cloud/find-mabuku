import { useState } from "react";
import { toast } from "sonner";
import { useLocation } from "wouter";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import type { LibraryItem } from "./catalog";

export function readerPath(item: Pick<LibraryItem, "itemType" | "id">) {
  return `/read/${item.itemType}/${item.id}`;
}

export function useBookActions() {
  const { user } = useAuth();
  const utils = trpc.useUtils();
  const [, navigate] = useLocation();
  const keysQuery = trpc.library.saved.keys.useQuery(undefined, { enabled: Boolean(user), retry: false });
  const savedKeys = new Set(keysQuery.data ?? []);
  const [shareItem, setShareItem] = useState<LibraryItem | null>(null);

  const toggleSave = trpc.library.saved.toggle.useMutation({
    onSuccess: (result) => {
      void utils.library.saved.keys.invalidate();
      void utils.library.saved.list.invalidate();
      toast.success(result.saved ? "Saved to your dashboard" : "Removed from saved");
    },
    onError: (error) => toast.error(error.message),
  });

  const openItem = (item: LibraryItem) => {
    navigate(readerPath(item));
  };

  const handleToggleSave = (item: LibraryItem) => {
    if (!user) {
      toast("Sign in to save resources to your dashboard.");
      navigate(`/signin?returnTo=${encodeURIComponent(readerPath(item))}`);
      return;
    }
    toggleSave.mutate({ itemType: item.itemType, itemId: item.id });
  };

  return { savedKeys, handleToggleSave, openItem, shareItem, setShareItem };
}
