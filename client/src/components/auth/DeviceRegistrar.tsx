import { useEffect, useRef } from "react";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { getDeviceId } from "@/lib/device";

/**
 * Registers this browser against the signed-in account once per page load so
 * the admin device list shows phones and laptops even when the learner only
 * browses. Repeated calls are cheap because the server throttles them.
 */
export function DeviceRegistrar() {
  const { user } = useAuth();
  const touch = trpc.devices.touch.useMutation();
  const registered = useRef<number | null>(null);

  useEffect(() => {
    if (!user || registered.current === user.id) return;
    if (!getDeviceId()) return;
    registered.current = user.id;
    touch.mutate();
  }, [user, touch]);

  return null;
}
