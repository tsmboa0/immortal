import { ModelsClient } from "@/components/models/models-client";

export default function ModelsPage() {
  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-heading text-2xl font-bold text-white md:text-3xl">
          Models
        </h1>
        <p className="mt-1 text-sm text-zinc-500">
          Configure LLM providers and routing for agent reasoning.
        </p>
      </div>
      <ModelsClient />
    </div>
  );
}
