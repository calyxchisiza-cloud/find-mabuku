import { useEffect, useRef, useState } from "react";
import { Loader2, Phone, UploadCloud } from "lucide-react";
import { Link } from "wouter";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/library/ConfirmDialog";
import { trpc } from "@/lib/trpc";
import { momoOperators, mwk, readFileAsDataUrl, Field, inputClass } from "@/components/account/accountShared";

export function SellingPanel() {
  const utils = trpc.useUtils();
  const mine = trpc.marketplace.mine.useQuery();
  const [profile, setProfile] = useState({ displayName: "", bio: "", phone: "", operator: "airtel" as "airtel" | "tnm", payoutPhone: "" });
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [form, setForm] = useState({
    title: "",
    itemType: "book" as "book" | "pamphlet" | "paper" | "notes" | "other",
    subject: "",
    qualification: "",
    form: "",
    priceMwk: "3000",
    description: "",
    rights: false,
  });
  const fileRef = useRef<HTMLInputElement>(null);
  const coverRef = useRef<HTMLInputElement>(null);
  const [pendingUnlistId, setPendingUnlistId] = useState<number | null>(null);

  useEffect(() => {
    if (!mine.data || profileLoaded) return;
    setProfile({
      displayName: mine.data.profile?.displayName ?? "",
      bio: mine.data.profile?.bio ?? "",
      phone: mine.data.profile?.phone ?? "",
      operator: (mine.data.profile?.payoutOperator as "airtel" | "tnm") ?? "airtel",
      payoutPhone: mine.data.profile?.payoutPhone ?? "",
    });
    setProfileLoaded(true);
  }, [mine.data, profileLoaded]);

  const saveProfile = trpc.marketplace.saveSellerProfile.useMutation({
    onSuccess: () => { toast.success("Seller profile saved."); void mine.refetch(); },
    onError: (error) => toast.error(error.message),
  });
  const create = trpc.marketplace.create.useMutation({
    onSuccess: async () => {
      toast.success("Listing published. Buyers can see it immediately.");
      setForm({ ...form, title: "", subject: "", qualification: "", form: "", description: "", rights: false });
      if (fileRef.current) fileRef.current.value = "";
      if (coverRef.current) coverRef.current.value = "";
      await Promise.all([mine.refetch(), utils.marketplace.list.invalidate()]);
    },
    onError: (error) => toast.error(error.message),
  });
  const setStatus = trpc.marketplace.setStatus.useMutation({
    onMutate: async ({ id, status }) => {
      await utils.marketplace.mine.cancel();
      const previous = utils.marketplace.mine.getData();
      utils.marketplace.mine.setData(undefined, (current) => {
        if (!current) return current;
        return { ...current, listings: current.listings.map((listing) => listing.id === id ? { ...listing, status } : listing) };
      });
      return { previous };
    },
    onSuccess: () => { toast.success("Listing updated."); void mine.refetch(); void utils.marketplace.list.invalidate(); },
    onError: (error, _input, context) => {
      if (context?.previous) utils.marketplace.mine.setData(undefined, context.previous);
      toast.error(error.message);
    },
  });

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const file = fileRef.current?.files?.[0];
    if (!file) { toast.error("Choose the PDF you want to sell."); return; }
    if (file.size > 30 * 1024 * 1024) { toast.error("PDFs must be 30 MB or smaller."); return; }
    if (!form.rights) { toast.error("Confirm that you own the rights to sell this file."); return; }
    const price = Number(form.priceMwk);
    if (!Number.isFinite(price) || price < 500) { toast.error("Set a price of at least MK 500."); return; }
    const pdf = await readFileAsDataUrl(file);
    const coverFile = coverRef.current?.files?.[0];
    const cover = coverFile ? await readFileAsDataUrl(coverFile) : undefined;
    await create.mutateAsync({
      title: form.title,
      itemType: form.itemType,
      subject: form.subject,
      qualification: form.qualification || undefined,
      form: form.form || undefined,
      priceMwk: Math.round(price),
      description: form.description || undefined,
      rightsConfirmed: true,
      fileName: file.name,
      fileBase64: pdf.split(",")[1] ?? "",
      coverBase64: cover,
    });
  };

  return (
    <div className="space-y-4">
      <section className="rounded-3xl border border-border bg-white p-6">
        <h2 className="font-display text-xl font-semibold">Seller profile</h2>
        <p className="mt-1 text-xs text-muted">This is the name buyers see. Payout details are used to pre-fill withdrawals.</p>
        <form
          className="mt-4 grid gap-3 sm:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (profile.displayName.trim().length < 2) { toast.error("Add the name buyers should see."); return; }
            saveProfile.mutate({
              displayName: profile.displayName,
              bio: profile.bio.trim() || null,
              phone: profile.phone.trim() || undefined,
              operator: profile.operator,
              payoutPhone: profile.payoutPhone.trim() || undefined,
            });
          }}
        >
          <Field label="Display name"><input className={inputClass} value={profile.displayName} onChange={(event) => setProfile({ ...profile, displayName: event.target.value })} placeholder="e.g. Chisomo's Science Notes" /></Field>
          <Field label="Phone"><input className={inputClass} inputMode="tel" value={profile.phone} onChange={(event) => setProfile({ ...profile, phone: event.target.value })} placeholder="09xxxxxxxx" /></Field>
          <Field label="Payout operator">
            <select className={inputClass} value={profile.operator} onChange={(event) => setProfile({ ...profile, operator: event.target.value as typeof profile.operator })}>
              {momoOperators.map((entry) => <option key={entry.id} value={entry.id}>{entry.label}</option>)}
            </select>
          </Field>
          <Field label="Payout phone"><input className={inputClass} inputMode="tel" value={profile.payoutPhone} onChange={(event) => setProfile({ ...profile, payoutPhone: event.target.value })} placeholder="09xxxxxxxx" /></Field>
          <div className="sm:col-span-2">
            <Field label="Short bio (optional)"><textarea className="mt-1.5 min-h-20 w-full rounded-xl border border-border bg-white px-3 py-2 text-sm text-ink outline-none focus:border-green" value={profile.bio} onChange={(event) => setProfile({ ...profile, bio: event.target.value })} maxLength={500} /></Field>
          </div>
          <div className="sm:col-span-2"><Button type="submit" variant="outline" disabled={saveProfile.isPending}>{saveProfile.isPending ? <Loader2 size={15} className="animate-spin" /> : null} Save seller profile</Button></div>
        </form>
      </section>

      <section className="rounded-3xl border border-border bg-white p-6">
        <h2 className="font-display text-xl font-semibold">Sell a new file</h2>
        <p className="mt-1 text-xs leading-6 text-muted">Books, pamphlets, papers and notes. PDF only, up to 30 MB. You keep 90% of every sale. Listings go live as soon as you publish — you are responsible for owning the rights.</p>
        <form className="mt-4 grid gap-3 sm:grid-cols-2" onSubmit={submit}>
          <div className="sm:col-span-2">
            <Field label="Title"><input className={inputClass} value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} placeholder="e.g. Form 4 Biology Revision Pamphlet" /></Field>
          </div>
          <Field label="Type">
            <select className={inputClass} value={form.itemType} onChange={(event) => setForm({ ...form, itemType: event.target.value as typeof form.itemType })}>
              <option value="book">Book</option>
              <option value="pamphlet">Pamphlet</option>
              <option value="paper">Paper</option>
              <option value="notes">Notes</option>
              <option value="other">Other</option>
            </select>
          </Field>
          <Field label="Subject"><input className={inputClass} value={form.subject} onChange={(event) => setForm({ ...form, subject: event.target.value })} placeholder="Biology" /></Field>
          <Field label="Qualification (optional)"><input className={inputClass} value={form.qualification} onChange={(event) => setForm({ ...form, qualification: event.target.value })} placeholder="Secondary school" /></Field>
          <Field label="Form / year (optional)"><input className={inputClass} value={form.form} onChange={(event) => setForm({ ...form, form: event.target.value })} placeholder="Form 4" /></Field>
          <Field label="Price (MK)" hint="Minimum MK 500"><input className={inputClass} inputMode="numeric" value={form.priceMwk} onChange={(event) => setForm({ ...form, priceMwk: event.target.value.replace(/[^\d]/g, "") })} /></Field>
          <Field label="Cover image (optional)" hint="JPG or PNG, shows in the library"><input ref={coverRef} type="file" accept="image/jpeg,image/png" className="mt-1.5 block w-full text-xs text-muted" /></Field>
          <div className="sm:col-span-2">
            <Field label="Description (optional)"><textarea className="mt-1.5 min-h-24 w-full rounded-xl border border-border bg-white px-3 py-2 text-sm text-ink outline-none focus:border-green" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} maxLength={5000} /></Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="PDF file" hint="Up to 30 MB"><input ref={fileRef} type="file" accept="application/pdf" className="mt-1.5 block w-full text-xs text-muted" /></Field>
          </div>
          <label className="flex items-start gap-2 text-xs leading-5 text-muted sm:col-span-2">
            <input type="checkbox" className="mt-0.5" checked={form.rights} onChange={(event) => setForm({ ...form, rights: event.target.checked })} />
            I wrote this material or own the rights to sell it, and I am not uploading someone else's copyrighted book.
          </label>
          <div className="sm:col-span-2">
            <Button type="submit" className="h-11 bg-green text-white hover:bg-green/90" disabled={create.isPending}>
              {create.isPending ? <Loader2 size={15} className="animate-spin" /> : <UploadCloud size={15} />} Publish listing
            </Button>
          </div>
        </form>
      </section>

      <section className="rounded-3xl border border-border bg-white p-6">
        <h2 className="font-display text-xl font-semibold">Your listings</h2>
        {mine.data?.listings.length ? (
          <div className="mt-4 divide-y divide-border">
            {mine.data.listings.map((listing) => (
              <div key={listing.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-semibold text-ink">{listing.title}</p>
                  <p className="text-xs text-muted">{mwk(listing.priceMwk)} · {listing.purchaseCount} sold · {listing.status}</p>
                </div>
                <div className="flex gap-2">
                  <Link href={`/api/market/${listing.id}/file`} target="_blank"><Button size="sm" variant="outline">View file</Button></Link>
                  {listing.status === "published" ? (
                    <Button size="sm" variant="ghost" disabled={setStatus.isPending} onClick={() => setPendingUnlistId(listing.id)}>Unlist</Button>
                  ) : listing.status === "unlisted" ? (
                    <Button size="sm" variant="ghost" onClick={() => setStatus.mutate({ id: listing.id, status: "published" })}>Publish</Button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="mt-3 text-sm text-muted">You have not published anything yet.</p>
        )}
      </section>
      <ConfirmDialog
        open={pendingUnlistId !== null}
        title="Unlist this book?"
        description="Buyers will no longer see it. People who already bought it keep access. You can publish it again later."
        confirmLabel="Yes, unlist"
        danger
        pending={setStatus.isPending}
        onConfirm={() => {
          if (pendingUnlistId !== null) setStatus.mutate({ id: pendingUnlistId, status: "unlisted" }, { onSettled: () => setPendingUnlistId(null) });
        }}
        onClose={() => { if (!setStatus.isPending) setPendingUnlistId(null); }}
      />
    </div>
  );
}
