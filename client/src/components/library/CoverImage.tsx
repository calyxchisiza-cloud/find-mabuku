import { useState } from "react";
import { coverKeys } from "./coverKeys";
import { coverUrl, type LibraryItem } from "./catalog";

export function CoverImage({ item }: { item: LibraryItem }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  if (!item.coverSrc && !coverKeys.has(`${item.itemType}-${item.id}`)) return null;
  return <img src={coverUrl(item)} alt="" aria-hidden="true" loading="lazy" decoding="async" className="cover-art" onError={() => setFailed(true)} />;
}
