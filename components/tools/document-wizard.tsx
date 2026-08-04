"use client";

import { useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, Download, FileText, RotateCcw } from "lucide-react";
import { DOCUMENT_TEMPLATES, getDocumentTemplate, type Answers } from "@/lib/document-templates";
import { downloadFile } from "@/lib/utils";
import { StatusBanner } from "@/components/tools/tool-shell";

type Phase = "elegir" | "preguntas" | "listo";

export function DocumentWizard() {
  const [templateSlug, setTemplateSlug] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>("elegir");
  const [stepIndex, setStepIndex] = useState(0);
  const [answers, setAnswers] = useState<Answers>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const template = templateSlug ? getDocumentTemplate(templateSlug) : undefined;
  const currentField = template?.fields[stepIndex];

  const blocks = useMemo(() => (template ? template.generate(answers) : []), [template, answers]);
  const previewText = useMemo(
    () => blocks.filter((b) => b.type === "paragraph" || b.type === "heading").map((b) => ("text" in b ? b.text : "")).join("\n\n"),
    [blocks]
  );

  function selectTemplate(slug: string) {
    setTemplateSlug(slug);
    setAnswers({});
    setStepIndex(0);
    setPhase("preguntas");
    setError("");
  }

  function goNext() {
    if (!template || !currentField) return;
    if (currentField.required && !answers[currentField.id]?.trim()) {
      setError("Este dato es necesario para generar el documento.");
      return;
    }
    setError("");
    if (stepIndex < template.fields.length - 1) {
      setStepIndex((i) => i + 1);
    } else {
      setPhase("listo");
    }
  }

  function goBack() {
    setError("");
    if (stepIndex === 0) {
      setPhase("elegir");
      setTemplateSlug(null);
    } else {
      setStepIndex((i) => i - 1);
    }
  }

  function startOver() {
    setTemplateSlug(null);
    setAnswers({});
    setStepIndex(0);
    setPhase("elegir");
    setError("");
  }

  async function handleDownload(format: "pdf" | "docx") {
    if (!template) return;
    setBusy(true);
    setError("");
    try {
      if (format === "pdf") {
        const { renderDocumentPdf } = await import("@/lib/document-templates/renderer-pdf");
        const blob = await renderDocumentPdf(blocks);
        downloadFile(blob, `${template.suggestedFilename(answers)}.pdf`);
      } else {
        const { renderDocumentDocx } = await import("@/lib/document-templates/renderer-docx");
        const blob = await renderDocumentDocx(blocks);
        downloadFile(blob, `${template.suggestedFilename(answers)}.docx`);
      }
    } catch {
      setError("No se pudo generar el documento. Probá de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  // ---- Phase: choose document type ----
  if (phase === "elegir" || !template) {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {DOCUMENT_TEMPLATES.map((t) => (
          <button
            key={t.slug}
            onClick={() => selectTemplate(t.slug)}
            className="flex flex-col items-start gap-2 rounded-xl2 border border-ink-950/8 bg-white p-5 text-left shadow-soft transition-all hover:-translate-y-0.5 hover:border-signal-violet/40 dark:border-white/8 dark:bg-ink-900 dark:shadow-soft-dark"
          >
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-signal-gradient text-white">
              <FileText size={18} />
            </span>
            <p className="font-display font-semibold">{t.name}</p>
            <p className="text-sm text-ink-950/60 dark:text-white/60">{t.shortDescription}</p>
          </button>
        ))}
      </div>
    );
  }

  // ---- Phase: one question at a time ----
  if (phase === "preguntas" && currentField) {
    const progress = ((stepIndex + 1) / template.fields.length) * 100;
    return (
      <div className="mx-auto max-w-lg">
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-ink-950/10 dark:bg-white/10">
          <div className="h-full bg-signal-gradient transition-all" style={{ width: `${progress}%` }} />
        </div>
        <p className="mt-2 text-xs text-ink-950/45 dark:text-white/45">
          Pregunta {stepIndex + 1} de {template.fields.length} · {template.name}
        </p>

        <label className="mt-6 block text-lg font-medium">
          {currentField.label}
          {currentField.required && <span className="text-signal-coral"> *</span>}
        </label>
        {currentField.helpText && <p className="mt-1 text-sm text-ink-950/50 dark:text-white/50">{currentField.helpText}</p>}

        <div className="mt-4">
          {currentField.type === "textarea" ? (
            <textarea
              autoFocus
              value={answers[currentField.id] || ""}
              onChange={(e) => setAnswers((a) => ({ ...a, [currentField.id]: e.target.value }))}
              placeholder={currentField.placeholder}
              rows={4}
              className="w-full rounded-xl2 border border-ink-950/15 bg-paper-50 p-4 text-sm outline-none focus-visible:border-signal-violet dark:border-white/15 dark:bg-ink-950"
            />
          ) : currentField.type === "select" ? (
            <select
              autoFocus
              value={answers[currentField.id] || ""}
              onChange={(e) => setAnswers((a) => ({ ...a, [currentField.id]: e.target.value }))}
              className="w-full rounded-xl2 border border-ink-950/15 bg-paper-50 px-4 py-3 text-sm dark:border-white/15 dark:bg-ink-950"
            >
              <option value="">Elegí una opción…</option>
              {currentField.options?.map((opt) => (
                <option key={opt} value={opt}>{opt}</option>
              ))}
            </select>
          ) : (
            <input
              autoFocus
              type={currentField.type === "date" ? "date" : "text"}
              value={answers[currentField.id] || ""}
              onChange={(e) => setAnswers((a) => ({ ...a, [currentField.id]: e.target.value }))}
              onKeyDown={(e) => e.key === "Enter" && goNext()}
              placeholder={currentField.placeholder}
              className="w-full rounded-xl2 border border-ink-950/15 bg-paper-50 px-4 py-3 text-sm outline-none focus-visible:border-signal-violet dark:border-white/15 dark:bg-ink-950"
            />
          )}
        </div>

        {error && (
          <div className="mt-3">
            <StatusBanner kind="error">{error}</StatusBanner>
          </div>
        )}

        <div className="mt-6 flex justify-between">
          <button onClick={goBack} className="chip inline-flex items-center gap-1.5">
            <ArrowLeft size={14} /> Atrás
          </button>
          <button onClick={goNext} className="inline-flex items-center gap-1.5 rounded-full bg-signal-gradient px-5 py-2.5 text-sm font-medium text-white">
            {stepIndex === template.fields.length - 1 ? "Ver documento" : "Siguiente"} <ArrowRight size={14} />
          </button>
        </div>
      </div>
    );
  }

  // ---- Phase: ready — preview and download ----
  return (
    <div className="mx-auto max-w-2xl">
      <p className="text-xs font-medium uppercase tracking-wide text-ink-950/45 dark:text-white/45">{template.name}</p>
      <div className="mt-3 max-h-96 overflow-y-auto whitespace-pre-line rounded-xl2 border border-ink-950/8 bg-white p-6 text-sm leading-relaxed shadow-soft dark:border-white/8 dark:bg-ink-900 dark:shadow-soft-dark">
        {previewText}
      </div>

      <div className="mt-4 rounded-xl2 border border-amber-500/25 bg-amber-500/5 p-4 text-sm text-amber-700 dark:text-amber-400">
        {template.disclaimer}
      </div>

      {error && (
        <div className="mt-3">
          <StatusBanner kind="error">{error}</StatusBanner>
        </div>
      )}

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
        <button onClick={() => setPhase("preguntas")} className="chip inline-flex items-center gap-1.5">
          <ArrowLeft size={14} /> Editar respuestas
        </button>
        <div className="flex flex-wrap gap-2">
          <button onClick={() => handleDownload("pdf")} disabled={busy} className="inline-flex items-center gap-1.5 rounded-full bg-signal-gradient px-5 py-2.5 text-sm font-medium text-white disabled:opacity-50">
            <Download size={14} /> {busy ? "Generando…" : "Descargar PDF"}
          </button>
          <button onClick={() => handleDownload("docx")} disabled={busy} className="chip inline-flex items-center gap-1.5">
            <Download size={14} /> Descargar Word
          </button>
          <button onClick={startOver} className="chip inline-flex items-center gap-1.5">
            <RotateCcw size={14} /> Empezar de nuevo
          </button>
        </div>
      </div>
    </div>
  );
}
