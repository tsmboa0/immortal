import { getCreatorSession } from "@/lib/session";
import { WorkforceClient } from "@/components/workforce/workforce-client";

export default async function WorkforcePage() {
  const creator = await getCreatorSession();
  if (!creator) return null;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-heading text-2xl font-bold text-white md:text-3xl">
          Human workforce
        </h1>
        <p className="mt-1 text-sm text-zinc-500">
          Post bounties and track Rent-a-Human jobs for your agents.
        </p>
      </div>
      <WorkforceClient
        agents={creator.agents.map((a) => ({ id: a.id, name: a.name }))}
      />
    </div>
  );
}
