"use client";

import { useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CircleAlert, CircleCheck, MapPin } from "lucide-react";

import type { ResidentReportView } from "@api/reports.ts";

import { submitReportAction } from "@/app/(resident)/report/actions";
import { AssessmentText } from "@/components/resident/assessment-text";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { CATEGORIES, CATEGORY_META, type Category } from "@/lib/civic";
import { cn } from "@/lib/utils";

// Limits match the server validation in services/api/src/reports.ts (ARCHITECTURE.md 3.7):
// reject, never truncate. These checks give quick feedback only; the server validates again.
const TITLE_MAX = 120;
const DESCRIPTION_MAX = 2000;
const ADDRESS_MAX = 300;

type Errors = Partial<Record<"category" | "title" | "description" | "address", string>>;

function isCategory(value: string | null): value is Category {
  return value !== null && (CATEGORIES as readonly string[]).includes(value);
}

// Idempotency key for one report (the server ignores a repeat of the same key). Falls back to
// getRandomValues where randomUUID is unavailable (non-HTTPS origins other than localhost).
function newRequestId(): string {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

const SEND_FAILED = "Your report was not sent. We could not reach CivicSignal. Check your connection and try again.";

export function ReportForm() {
  const params = useSearchParams();
  const initial = params.get("category");
  const [category, setCategory] = useState<Category | null>(isCategory(initial) ? initial : null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [address, setAddress] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [sent, setSent] = useState<ResidentReportView | null>(null);
  const [pending, startTransition] = useTransition();
  // Kept across retries of the same report so a resend cannot create a duplicate.
  const requestId = useRef<string | null>(null);

  function validate(): Errors {
    const next: Errors = {};
    if (!category) next.category = "Choose the kind of problem.";
    if (!title.trim()) next.title = "Add a short title.";
    else if (title.length > TITLE_MAX) next.title = `Keep the title under ${TITLE_MAX} characters.`;
    if (!description.trim()) next.description = "Describe what you see.";
    else if (description.length > DESCRIPTION_MAX) next.description = `Keep the description under ${DESCRIPTION_MAX} characters.`;
    if (!address.trim()) next.address = "Add a street address or landmark.";
    else if (address.length > ADDRESS_MAX) next.address = `Keep the location under ${ADDRESS_MAX} characters.`;
    return next;
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const next = validate();
    setErrors(next);
    setFormError(null);
    if (Object.keys(next).length > 0) return;

    requestId.current ??= newRequestId();
    const payload = { category, title, description, address, requestId: requestId.current };
    startTransition(async () => {
      try {
        const result = await submitReportAction(payload);
        if (result.ok) {
          requestId.current = null;
          setSent(result.report);
        } else if (result.reason === "validation") {
          const { requestId: requestIdError, ...fieldErrors } = result.fieldErrors;
          setErrors(fieldErrors);
          if (requestIdError) {
            requestId.current = null;
            setFormError(requestIdError);
          }
        } else {
          setFormError(`Your report was not sent. ${result.message} Please try again in a moment.`);
        }
      } catch {
        setFormError(SEND_FAILED);
      }
    });
  }

  function startOver() {
    setSent(null);
    setTitle("");
    setDescription("");
    setAddress("");
    setErrors({});
    setFormError(null);
  }

  if (sent) {
    return (
      <section aria-live="polite" className="rounded-lg border border-signal bg-signal-tint p-5">
        <h2 className="flex items-center gap-2 text-lg font-semibold text-signal-strong">
          <CircleCheck aria-hidden className="size-5 shrink-0" />
          Report sent
        </h2>
        <p className="mt-2 text-sm">
          The city has your report. Its status is <span className="font-semibold">Reported</span>. Keep this tracking
          code to follow the repair.
        </p>
        <p className="mt-4 rounded-md border bg-card px-3 py-2 font-mono text-base font-semibold break-all">
          {sent.trackingCode}
        </p>
        <dl className="mt-4 grid gap-2 text-sm">
          <div>
            <dt className="text-slate">Problem</dt>
            <dd className="font-semibold">
              {CATEGORY_META[sent.category].label}: {sent.title}
            </dd>
          </div>
          <div>
            <dt className="text-slate">Location</dt>
            <dd className="font-semibold">{sent.address}</dd>
          </div>
          <div>
            <dt className="text-slate">Automatic assessment</dt>
            <dd className="font-semibold">
              <AssessmentText report={sent} />
            </dd>
          </div>
        </dl>
        <div className="mt-5 flex flex-col gap-2 sm:flex-row">
          <Link
            href="/my-reports"
            className="inline-flex h-10 items-center justify-center rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-signal-strong"
          >
            See your reports
          </Link>
          <Button variant="outline" onClick={startOver}>
            Report another issue
          </Button>
        </div>
      </section>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate aria-busy={pending} className="grid gap-6">
      {formError && (
        <div role="alert" className="flex items-start gap-2 rounded-md border border-hazard/40 bg-card p-3 text-sm font-medium text-hazard">
          <CircleAlert aria-hidden className="mt-0.5 size-4 shrink-0" />
          {formError}
        </div>
      )}
      <fieldset className="grid gap-3" aria-describedby={errors.category ? "category-error" : undefined}>
        <legend className="text-sm font-semibold">What kind of problem is it?</legend>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {CATEGORIES.map((value) => {
            const { label, icon: Icon } = CATEGORY_META[value];
            const selected = category === value;
            return (
              <label
                key={value}
                className={cn(
                  "flex cursor-pointer items-center gap-2 rounded-md border bg-card px-3 py-3 text-sm font-medium has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring",
                  selected && "border-signal bg-signal-tint text-signal-strong",
                )}
              >
                <input
                  type="radio"
                  name="category"
                  value={value}
                  checked={selected}
                  onChange={() => setCategory(value)}
                  className="sr-only"
                />
                <Icon aria-hidden className="size-4 shrink-0" />
                {label}
              </label>
            );
          })}
        </div>
        {errors.category && <FieldError id="category-error">{errors.category}</FieldError>}
      </fieldset>

      <div className="grid gap-2">
        <Label htmlFor="title">Short title</Label>
        <Input
          id="title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="For example: Deep pothole outside the post office"
          aria-invalid={Boolean(errors.title)}
          aria-describedby={errors.title ? "title-error" : undefined}
        />
        {errors.title && <FieldError id="title-error">{errors.title}</FieldError>}
      </div>

      <div className="grid gap-2">
        <Label htmlFor="description">What do you see?</Label>
        <Textarea
          id="description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Size, how long it has been there, any danger to people or traffic."
          aria-invalid={Boolean(errors.description)}
          aria-describedby={errors.description ? "description-error description-count" : "description-count"}
        />
        <p id="description-count" className="text-xs text-slate tabular-nums">
          {description.length} of {DESCRIPTION_MAX} characters
        </p>
        {errors.description && <FieldError id="description-error">{errors.description}</FieldError>}
      </div>

      <div className="grid gap-2">
        <Label htmlFor="address">Where is it?</Label>
        <div className="relative">
          <MapPin aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate" />
          <Input
            id="address"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Street address or nearby landmark"
            className="pl-9"
            aria-invalid={Boolean(errors.address)}
            aria-describedby={errors.address ? "address-error" : undefined}
          />
        </div>
        {errors.address && <FieldError id="address-error">{errors.address}</FieldError>}
      </div>

      <div className="flex flex-col gap-3 border-t pt-5 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-slate">You do not need an account. You will get a tracking code instead.</p>
        <Button type="submit" size="lg" className="w-full sm:w-auto" disabled={pending}>
          {pending ? "Sending report..." : "Send report"}
        </Button>
      </div>
    </form>
  );
}

function FieldError({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p id={id} className="flex items-center gap-1.5 text-sm font-medium text-hazard">
      <CircleAlert aria-hidden className="size-4 shrink-0" />
      {children}
    </p>
  );
}
