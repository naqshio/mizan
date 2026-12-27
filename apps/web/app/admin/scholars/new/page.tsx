import { ProvisionForm } from "@/components/admin/ProvisionForm";

export default function NewScholarPage() {
  return (
    <section aria-labelledby="provision-heading" className="flex max-w-3xl flex-col gap-6">
      <div>
        <h1 id="provision-heading" className="font-serif text-3xl">
          Provision a scholar
        </h1>
        <p className="text-mist">
          Creates a private account through the Supabase Admin API. Public registration is disabled, so this is the only
          way scholars join MIZAN.
        </p>
      </div>
      <ProvisionForm />
    </section>
  );
}
