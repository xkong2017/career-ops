"use client";

import { useMemo } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Loader2, RotateCcw, Sparkles, TriangleAlert, Users } from "lucide-react";
import { useJobs } from "@/components/jobs/job-store";
import { CostBadge } from "@/components/cost/cost-badge";
import { verdictButtonState } from "@/lib/pdf-button-state.mjs";
import { pipelineQuery } from "@/lib/pipeline-navigation.mjs";

// Two application-time research runs that the portal used to leave to the CLI:
//
//   company-research → modes/deep.md's evidence pass (products, then the
//                      employee-review digest). Writes nothing; the digest is
//                      the run's reply, kept in the run log.
//   find-contacts    → modes/contacto.md's discovery + drafting (warm leads
//                      from data/contacts.tsv, then a cold target). Nobody is
//                      contacted, ever — it only drafts.
//
// Both are read-only workers (CAPS.webSearchOnly), so this button can never write
// a user file or reach a bot-protected page through the agent: the mode's rules
// and the tool scope agree.

export type ResearchKind = "company-research" | "find-contacts";

const COPY: Record<ResearchKind, {
  idle: string;
  idleTitle: string;
  running: string;
  ready: string;
  title: string;
  subtitle: string;
}> = {
  "company-research": {
    idle: "Company research",
    idleTitle: "What this company sells and what employees say about it, with sources",
    running: "Researching company…",
    ready: "View company research",
    title: "Company research",
    subtitle: "products + employee reviews",
  },
  "find-contacts": {
    idle: "Find contacts",
    idleTitle: "Who to reach out to here, plus a drafted message (nothing is sent)",
    running: "Finding contacts…",
    ready: "View contacts",
    title: "Contacts",
    subtitle: "referral targets + drafts",
  },
};

export function ResearchRunButton({ n, company, kind }: { n: string; company: string; kind: ResearchKind }) {
  const { jobs, startJob } = useJobs();
  const listQuery = pipelineQuery(useSearchParams().toString());
  const jobQuery = listQuery ? `?${listQuery}` : "";
  const job = useMemo(
    () => jobs.filter((j) => j.kind === kind && j.input === n).sort((a, b) => b.startedAt - a.startedAt)[0],
    [jobs, kind, n],
  );
  const state = verdictButtonState(job);
  const copy = COPY[kind];
  const Icon = kind === "find-contacts" ? Users : Sparkles;

  const start = () =>
    startJob({
      title: `${copy.title} · ${company}`,
      subtitle: copy.subtitle,
      kind,
      input: n,
      page: `/pipeline/${n}`,
    });

  if (state.kind === "running")
    return (
      <Link
        href={`/jobs/${state.jobId}${jobQuery}`}
        className="inline-flex items-center justify-center gap-1.5 rounded-full border border-brand/40 bg-brand-soft px-3 py-1 text-xs font-medium text-brand-text max-sm:min-h-[44px]"
      >
        <Loader2 className="size-3.5 motion-safe:animate-spin" /> {copy.running}
      </Link>
    );

  return (
    <>
      {state.kind === "ready" && job ? (
        <span className="inline-flex items-center gap-1">
          <Link
            href={`/jobs/${job.id}${jobQuery}`}
            className="inline-flex items-center justify-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-800 transition-colors hover:bg-emerald-500/15 dark:text-emerald-400 max-sm:min-h-[44px]"
          >
            <Icon className="size-3.5" /> {copy.ready}
          </Link>
          <button
            onClick={start}
            title="Run it again"
            aria-label={`${copy.title} again`}
            className="inline-flex items-center justify-center rounded-full p-1 text-faint transition-colors hover:text-brand-text max-sm:min-h-[44px] max-sm:min-w-[44px]"
          >
            <RotateCcw className="size-3" />
          </button>
        </span>
      ) : (
        <span className="inline-flex items-center gap-1.5">
          <button
            onClick={start}
            title={copy.idleTitle}
            className="inline-flex items-center justify-center gap-1.5 rounded-full border border-border px-3 py-1 text-xs font-medium text-muted transition-colors hover:border-brand/40 hover:text-brand-text max-sm:min-h-[44px]"
          >
            <Icon className="size-3.5" /> {copy.idle}
          </button>
          <CostBadge kind="spend" size="xs" />
        </span>
      )}
      {state.failure && (
        <Link
          href={`/jobs/${state.failure.jobId}${jobQuery}`}
          role="alert"
          title="Open the run log"
          className="inline-flex max-w-md items-start gap-1 text-xs text-red-700 hover:underline dark:text-red-400"
        >
          <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
          <span>{copy.title} did not finish. {state.failure.reason}</span>
        </Link>
      )}
    </>
  );
}
