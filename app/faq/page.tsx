import type { Metadata } from "next";
import Link from "next/link";
import SiteMenu from "../components/SiteMenu";

export const metadata: Metadata = { title: "Krillion · FAQ" };

const QA: [string, string][] = [
  [
    "How does scoring work?",
    "Every prompt has a curated answer list, and every answer sits in a rarity tier: Plankton 10, Too Clever 15, Schooler 30, Rare 60, Deep Cut 85, and one hidden One in a Krillion worth 100. Each point sinks you 10 metres, so a perfect 700 reaches the trench floor at 7,000 m.",
  ],
  [
    "What is “Too Clever”?",
    "The pick that feels obscure but that everyone reaches for. It scores a little more than the obvious answer and a lot less than a genuinely rare one.",
  ],
  [
    "My answer was rejected but it's right!",
    "Answer lists are hand-built and can miss things. Spelling is forgiving: close misspellings get a “did you mean” you confirm by submitting again, and when the clock runs out a close match is accepted automatically.",
  ],
  [
    "When does the daily dive reset?",
    "At midnight New York time. Everyone gets the same seven prompts each day, and you get one dive.",
  ],
  [
    "Can I play more?",
    "Yes: Unlimited serves fresh random dives as often as you like, and the Archive has every past daily dive. Neither affects your streak.",
  ],
];

export default function Faq() {
  return (
    <main className="page">
      <SiteMenu />
      <div className="page-inner">
        <p className="ds-done-krill">KRILLION</p>
        <h1 className="page-title">FAQ</h1>
        {QA.map(([q, a]) => (
          <section key={q} className="faq-item">
            <h2>{q}</h2>
            <p>{a}</p>
          </section>
        ))}
        <p className="page-links">
          <Link href="/" className="btn-quiet">
            BACK TO THE DIVE
          </Link>
        </p>
      </div>
    </main>
  );
}
