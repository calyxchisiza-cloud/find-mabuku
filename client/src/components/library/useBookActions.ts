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
    onMutate: async (input) => {
      await Promise.all([utils.library.saved.keys.cancel(), utils.library.saved.list.cancel()]);
      const previousKeys = utils.library.saved.keys.getData();
      const previousList = utils.library.saved.list.getData();
      const key = `${input.itemType}:${input.itemId}`;
      const unsaving = Boolean(previousKeys?.includes(key));
      utils.library.saved.keys.setData(undefined, (current) => {
        const next = new Set(current ?? []);
        if (next.has(key)) next.delete(key);
        else next.add(key);
        return [...next];
      });
      if (unsaving) {
        utils.library.saved.list.setData(undefined, (current) => {
          if (!current) return current;
          return input.itemType === "paper"
            ? { ...current, papers: current.papers.filter((paper) => paper.id !== input.itemId) }
            : { ...current, resources: current.resources.filter((resource) => resource.id !== input.itemId) };
        });
      }
      return { previousKeys, previousList };
    },
    onSuccess: (result) => {
      void utils.library.saved.keys.invalidate();
      void utils.library.saved.list.invalidate();
      toast.success(result.saved ? "Saved to your dashboard" : "Removed from saved");
    },
    onError: (error, _input, context) => {
      if (context?.previousKeys) utils.library.saved.keys.setData(undefined, context.previousKeys);
      if (context?.previousList) utils.library.saved.list.setData(undefined, context.previousList);
      toast.error(error.message);
    },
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
