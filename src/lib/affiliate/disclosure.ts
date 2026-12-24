import { earnsCommission, type Partner, type PartnerRelationship } from "@/data/partners";

type PaidRelationship = Exclude<PartnerRelationship, "unpaid">;

function paidSentence(name: string, relationship: PaidRelationship): string {
  switch (relationship) {
    case "affiliate":
      return `If you buy from ${name} through my link, I earn a commission at no extra cost to you.`;
    case "ambassador":
      return `I'm a ${name} ambassador. If you buy through my link, I may earn a commission at no extra cost to you.`;
    case "sponsored":
      return `${name} paid me to feature them here. If you buy through my link, I may also earn a commission at no extra cost to you.`;
    case "gifted":
      return `${name} sent me this for free. If you buy through my link, I may also earn a commission at no extra cost to you.`;
  }
}

/** "A", "A and B", "A, B and C". */
function joinNames(names: string[]): string {
  return names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

/**
 * The FTC disclosure for a block of partner links: one sentence per brand that pays me, then a note
 * naming the brands that don't. Null when none of them pay me, since there's nothing to disclose.
 */
export function disclosureText(partners: Partner[]): string | null {
  const paid = partners.filter(earnsCommission);
  if (paid.length === 0) return null;

  const sentences = paid.map((p) => paidSentence(p.name, p.relationship as PaidRelationship));
  const unpaid = partners.filter((p) => !earnsCommission(p)).map((p) => p.name);
  if (unpaid.length > 0) {
    sentences.push(`${joinNames(unpaid)} ${unpaid.length === 1 ? "doesn't" : "don't"} pay me anything.`);
  }
  return sentences.join(" ");
}
