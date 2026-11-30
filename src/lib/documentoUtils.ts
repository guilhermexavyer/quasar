import { EXTENSOES_ARQUIVO_COPIA, extensaoDoArquivo } from "@/lib/copiaArquivoUtils";

/**
 * Documentos anexados em Pessoas e Relacionamentos > Alunos e Colaboradores (aba Documentos).
 * Os arquivos ficam no bucket privado "documentos" do Storage, em "<tipo>/<uuid>/<nome>".
 */
export type TipoDocumento = "aluno" | "colaborador";

export const COLECAO_DOCUMENTO: Record<TipoDocumento, "aluno_documento" | "colaborador_documento"> = {
  aluno: "aluno_documento",
  colaborador: "colaborador_documento",
};

/** Campo do documento que aponta para o dono. */
export const CAMPO_DONO_DOCUMENTO: Record<TipoDocumento, "nr_seq_aluno" | "nr_seq_colaborador"> = {
  aluno: "nr_seq_aluno",
  colaborador: "nr_seq_colaborador",
};

/** Permissão (Pessoas e Relacionamentos) que libera a aba Documentos. */
export const PERMISSAO_DOCUMENTO: Record<TipoDocumento, string> = {
  aluno: "documentos_aluno",
  colaborador: "documentos_colaborador",
};

/**
 * Parâmetro "Tipos de arquivo para anexo" (Pessoas e Relacionamentos > Alunos/Colaboradores):
 * extensões em ds_regra, as mesmas opções e a mesma regra do parâmetro de Controle de Cópias
 * (nunca salvo = só PDF; salvo sem nenhuma = nenhuma).
 */
export const PARAMETRO_TIPOS_ARQUIVO_DOCUMENTO: Record<TipoDocumento, "aluno_param_tipos_arquivo" | "colaborador_param_tipos_arquivo"> = {
  aluno: "aluno_param_tipos_arquivo",
  colaborador: "colaborador_param_tipos_arquivo",
};

/** Tamanho máximo de um documento (também é o limite do bucket). */
export const TAMANHO_MAXIMO_DOCUMENTO = 50 * 1024 * 1024;

export function extensaoDocumentoPermitida(nome: string, permitidas: string[]): boolean {
  return permitidas.includes(extensaoDoArquivo(nome));
}

export function mimeDoDocumento(nome: string): string {
  const ext = extensaoDoArquivo(nome);
  return EXTENSOES_ARQUIVO_COPIA.find((e) => e.ext === ext)?.mime ?? "application/octet-stream";
}

/** Nome do arquivo (última parte do caminho salvo em ie_arquivo). */
export function nomeDoDocumento(caminho: string | null | undefined): string {
  const v = String(caminho ?? "");
  return v.slice(v.lastIndexOf("/") + 1);
}

/** Rota que devolve { url }: link público temporário do arquivo, para o visualizador do Google. */
export function urlDeVisualizacaoDoDocumento(caminho: string): string {
  return `/api/documentos/arquivo?caminho=${encodeURIComponent(caminho)}&visualizar=1`;
}

/** Rota que entrega o arquivo (o servidor redireciona para uma URL assinada de validade curta). */
export function urlDoDocumento(caminho: string, baixar = false): string {
  return `/api/documentos/arquivo?caminho=${encodeURIComponent(caminho)}${baixar ? "&baixar=1" : ""}`;
}
