import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { api } from "@/lib/api";

const DOCS = {
  terms: ["Terms of Service", [
    "These Terms govern your use of RayCollab, a marketplace connecting brands, creators and agencies.",
    "Accounts: you must provide accurate information, keep credentials secure and are responsible for activity on your account. Role-based access applies to brand, creator, agency and administrator accounts.",
    "Marketplace conduct: campaigns, proposals, messages and content must be lawful, accurate and comply with applicable advertising and sponsorship disclosure rules.",
    "Agreements: an agreement is formed only when one party accepts the other party's offer on RayCollab after both parties accept the Non-Circumvention Agreement. AI features produce suggestions only and never form agreements.",
    "Payments: provider-managed payments are not yet active. RayCollab does not hold funds. Future payments will be processed by licensed providers in supported countries only.",
    "Reviews: reviews are permitted only after completed collaborations and may be moderated for authenticity.",
    "Suspension: we may suspend accounts that breach these Terms, after review by an administrator.",
  ]],
  privacy: ["Privacy Policy", [
    "We collect account information, profile details, location you select (and, only with your permission, detected location), messages and usage data to operate the marketplace.",
    "Public profiles show the information you choose to publish. You can hide your city or your entire profile in Settings.",
    "Messages are scanned automatically to detect contact-sharing and off-platform payment requests before an agreement, to protect users. Flagged items may be reviewed by administrators.",
    "AI features process the data needed to generate suggestions. We do not use AI to fabricate metrics or reviews.",
    "You can request account deletion from Settings. Some records (agreements, audit logs) may be retained where required by law.",
  ]],
  "non-circumvention": ["Non-Circumvention Policy", [
    "To keep RayCollab sustainable and safe, parties introduced through RayCollab agree to negotiate, contract and pay for collaborations through the platform.",
    "Before an agreement, sharing phone numbers, emails, messaging handles or external payment links is restricted. Detected details are hidden and may be reviewed by a human.",
    "Public profile visibility is never blocked, and no system can completely prevent off-platform contact. Repeated violations may lead to warnings or suspension after review.",
    "You may appeal any automated decision from Settings → Safety.",
  ]],
  disclosure: ["Sponsorship Disclosure", [
    "Creators must clearly disclose paid partnerships according to the rules of their audience's country (for example ASCI in India, FTC in the US, ASA/CAP in the UK).",
    "RayCollab's AI Content Checker may flag missing disclosures, but creators and brands remain responsible for compliance.",
    "Sponsored placements on RayCollab are always clearly labeled.",
  ]],
};

export default function Legal() {
  const { doc } = useParams();
  const [nca, setNca] = useState(null);
  useEffect(() => { if (doc === "non-circumvention") api.get("/public/config").then((r) => setNca(r.data.nca_text)); }, [doc]);
  const [title, paras] = DOCS[doc] || DOCS.terms;
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16" data-testid={`legal-page-${doc}`}>
      <p className="eyebrow">Legal</p>
      <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight mt-3">{title}</h1>
      <p className="mt-4 text-xs font-mono text-amber-300">[Draft template — review with qualified legal counsel before launch]</p>
      <div className="mt-10 space-y-5 text-slate-300 leading-relaxed">
        {paras.map((p) => <p key={p}>{p}</p>)}
        {nca && <div className="surface p-6"><p className="eyebrow mb-2">Current agreement text</p><p className="text-sm">{nca}</p></div>}
      </div>
      <div className="mt-12 flex flex-wrap gap-4 text-sm">
        {Object.entries(DOCS).map(([k, [t]]) => <Link key={k} to={`/legal/${k}`} className="text-blue-400 hover:underline">{t}</Link>)}
      </div>
    </div>
  );
}
