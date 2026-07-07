import { getCreatorSession } from "@/lib/session";
import { SettingsClient } from "@/components/settings/settings-client";
import { toJsonSafe } from "@/lib/serialize-json";
import type { ComponentProps } from "react";

export default async function SettingsPage() {
  const creator = await getCreatorSession();
  if (!creator) return null;

  const serialized = toJsonSafe(creator);
  serialized.agents = serialized.agents.map((a) => ({
    ...a,
    capabilities:
      typeof a.capabilities === "object" && a.capabilities !== null
        ? a.capabilities
        : {},
  }));

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-heading text-2xl font-bold text-white md:text-3xl">
          Settings
        </h1>
        <p className="mt-1 text-sm text-zinc-500">
          Configure your agents and creator profile in one place.
        </p>
      </div>
      <SettingsClient
        creator={
          serialized as ComponentProps<typeof SettingsClient>["creator"]
        }
      />
    </div>
  );
}
