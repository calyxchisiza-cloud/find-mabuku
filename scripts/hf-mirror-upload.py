"""Upload the books staged by `npx tsx scripts/hf-mirror.ts stage` to Hugging Face.

Reads imports/hf-stage/manifest.json, uploads in small commits, keeps
books.json and the dataset card's attribution list up to date, and deletes
each downloaded copy once it is on Hugging Face. Needs HF_TOKEN in .env.

    python scripts/hf-mirror-upload.py
"""
import json
import os
import re
import sys

from huggingface_hub import CommitOperationAdd, HfApi, hf_hub_download

REPO = "Calyx265/find-mabuku-books"
STAGE = os.path.join("imports", "hf-stage")
BATCH_BYTES = 300 * 1024 * 1024


def token():
    with open(".env", encoding="utf-8") as env:
        for line in env:
            match = re.match(r'\s*HF_TOKEN\s*=\s*"?([^"\s]+)', line)
            if match:
                return match.group(1)
    sys.exit("HF_TOKEN is missing from .env")


def card(books):
    rows = "\n".join(
        f"| {b['title'].replace('|', '/')} | {b['licence']} | {b.get('sourceUrl') or ''} | `{b['repoPath']}` |"
        for b in sorted(books.values(), key=lambda b: b["title"].lower())
    )
    return f"""---
license: other
license_name: mixed-open-licences
pretty_name: Find Mabuku open textbooks
tags:
- education
- textbooks
- malawi
---

# Find Mabuku open textbooks

Openly licensed textbooks served to readers of [Find Mabuku](https://findmabuku.online),
a free learning library for students in Malawi. Each file is an unmodified copy of the
original, and keeps its own licence, listed below with a link to the original.
Only CC BY, CC BY-SA, CC BY-ND and public-domain books are included.

| Title | Licence | Original | File |
|---|---|---|---|
{rows}
"""


def main():
    manifest_path = os.path.join(STAGE, "manifest.json")
    with open(manifest_path, encoding="utf-8") as handle:
        manifest = json.load(handle)
    if not manifest:
        print("Nothing to upload.")
        return

    api = HfApi(token=token())
    api.create_repo(REPO, repo_type="dataset", private=False, exist_ok=True)
    try:
        with open(hf_hub_download(REPO, "books.json", repo_type="dataset", token=token()), encoding="utf-8") as handle:
            books = json.load(handle)
    except Exception:
        books = {}

    batch, size, done = [], 0, 0

    def flush():
        nonlocal batch, size, done
        if not batch:
            return
        for item in batch:
            books[item["repoPath"]] = {k: item[k] for k in ("id", "title", "licence", "sourceUrl", "repoPath")}
        operations = [CommitOperationAdd(path_in_repo=item["repoPath"], path_or_fileobj=item["file"]) for item in batch]
        operations.append(CommitOperationAdd("books.json", json.dumps(books, indent=1).encode("utf-8")))
        operations.append(CommitOperationAdd("README.md", card(books).encode("utf-8")))
        api.create_commit(REPO, repo_type="dataset", operations=operations, commit_message=f"Add {len(batch)} books")
        for item in batch:
            if item["temporary"] and os.path.abspath(item["file"]).startswith(os.path.abspath(STAGE)):
                os.remove(item["file"])
        done += len(batch)
        print(f"uploaded {done}/{len(manifest)}", flush=True)
        batch, size = [], 0

    for item in manifest:
        batch.append(item)
        size += os.path.getsize(item["file"])
        if size >= BATCH_BYTES or len(batch) >= 15:
            flush()
    flush()
    os.remove(manifest_path)


if __name__ == "__main__":
    os.environ.setdefault("HF_HUB_DISABLE_PROGRESS_BARS", "1")
    main()
