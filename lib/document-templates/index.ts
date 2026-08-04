import type { DocumentTemplate } from "@/lib/document-templates/types";
import { renunciaTemplate } from "@/lib/document-templates/templates/renuncia";
import { reclamoTemplate } from "@/lib/document-templates/templates/reclamo";
import { notaColegioTemplate } from "@/lib/document-templates/templates/nota-colegio";
import { presentacionTemplate } from "@/lib/document-templates/templates/presentacion";

export const DOCUMENT_TEMPLATES: DocumentTemplate[] = [renunciaTemplate, reclamoTemplate, presentacionTemplate, notaColegioTemplate];

export function getDocumentTemplate(slug: string): DocumentTemplate | undefined {
  return DOCUMENT_TEMPLATES.find((t) => t.slug === slug);
}

export * from "@/lib/document-templates/types";
