import type { Serie } from "@/types/serie";

export interface ColDef {
  key: keyof Serie;
  label: string;
  dataClass?: string;
  headerClass?: string;
}

export const SERIE_COLUMNS: ColDef[] = [
  { key: "nr_sequencia", label: "#", dataClass: "text-right" },
  { key: "ds_serie", label: "Descrição" },
  { key: "nr_seq_curso", label: "Curso" },
  { key: "ie_status", label: "Status" },
  { key: "dt_criacao", label: "Criação" },
  { key: "dt_alteracao", label: "Alteração" },
  { key: "ds_usuario_criacao", label: "Usuário criação" },
  { key: "ds_usuario_alteracao", label: "Usuário alteração" },
];

export const SERIE_FIELD_INFOS = {
  nr_sequencia: { type: "int64", field: "nr_sequencia", collection: "serie" },
  ds_serie: { type: "string", field: "ds_serie", collection: "serie" },
  nr_seq_curso: { type: "int64", field: "nr_seq_curso", collection: "serie" },
  ie_status: { type: "string", field: "ie_status", collection: "serie" },
  dt_criacao: { type: "string", field: "dt_criacao", collection: "serie" },
  dt_alteracao: { type: "string", field: "dt_alteracao", collection: "serie" },
} as const;
