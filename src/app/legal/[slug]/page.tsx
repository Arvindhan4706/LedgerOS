import Link from "next/link";

const LEGAL_DOCS: Record<string, { title: string; body: string[] }> = {
  privacy: {
    title: "Privacy Policy",
    body: [
      "LedgerOS processes your account, client, and invoice records strictly to provide freelancer invoicing and financial tracking.",
      "Your business data is isolated per account and never sold or shared with AI providers without your explicit opt-in consent.",
    ],
  },
  terms: {
    title: "Terms of Service",
    body: [
      "By using LedgerOS, you remain responsible for verifying your tax rates, invoice details, and regulatory obligations.",
    ],
  },
  support: {
    title: "Support",
    body: [
      "For assistance with your LedgerOS account, contact your platform administrator or export a full backup anytime from Settings.",
    ],
  },
};

export default async function LegalPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const doc = LEGAL_DOCS[slug] ?? {
    title: "Legal Information",
    body: ["Requested legal document not found."],
  };

  return (
    <div className="min-h-screen bg-[#f6f6f8] dark:bg-[#14131f] py-14 px-4">
      <div className="max-w-3xl mx-auto glass-card rounded-3xl p-8 space-y-5">
        <Link href="/" className="text-xs font-semibold text-[#8b6b4a] dark:text-[#d6b38a] hover:underline">
          ← Back to LedgerOS
        </Link>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{doc.title}</h1>
        <div className="space-y-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          {doc.body.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>
      </div>
    </div>
  );
}
