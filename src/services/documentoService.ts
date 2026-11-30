import { api, atualizarDado, criarDado, excluirDado, listarDados } from "@/lib/apiCliente";
import { notificarPrefixo, observar } from "@/lib/observador";
import { CAMPO_DONO_DOCUMENTO, COLECAO_DOCUMENTO, mimeDoDocumento, type TipoDocumento } from "@/lib/documentoUtils";
import type { Documento } from "@/types/documento";

const prefixo = (tipo: TipoDocumento) => `${COLECAO_DOCUMENTO[tipo]}:`;

function documentosDe(tipo: TipoDocumento, nrDono: number): Promise<Documento[]> {
  return listarDados<Documento>(COLECAO_DOCUMENTO[tipo], { [CAMPO_DONO_DOCUMENTO[tipo]]: nrDono });
}

/**
 * Acompanha os documentos de um aluno/colaborador (na hora para o que este navegador grava;
 * em até 15 segundos para o que outros usuários alteram). Retorna o cancelamento.
 */
export function observarDocumentos(
  tipo: TipoDocumento,
  nrDono: number,
  aoMudar: (documentos: Documento[]) => void,
  aoFalhar?: (erro: unknown) => void
): () => void {
  return observar(`${prefixo(tipo)}${nrDono}`, () => documentosDe(tipo, nrDono), aoMudar, aoFalhar);
}

export async function criarDocumento(tipo: TipoDocumento, nrDono: number, dados: Partial<Pick<Documento, "ds_documento" | "ie_arquivo">>): Promise<string> {
  const criado = await criarDado<Documento>(COLECAO_DOCUMENTO[tipo], { [CAMPO_DONO_DOCUMENTO[tipo]]: nrDono, ...dados });
  notificarPrefixo(prefixo(tipo));
  return String(criado.id);
}

export async function atualizarDocumento(tipo: TipoDocumento, id: string, dados: Partial<Pick<Documento, "ds_documento" | "ie_arquivo">>): Promise<void> {
  await atualizarDado(COLECAO_DOCUMENTO[tipo], id, dados);
  notificarPrefixo(prefixo(tipo));
}

export async function excluirDocumento(tipo: TipoDocumento, id: string): Promise<void> {
  await excluirDado(COLECAO_DOCUMENTO[tipo], id);
  notificarPrefixo(prefixo(tipo));
}

/** Exclui todos os documentos de um aluno/colaborador (usado ao excluir o registro; vão para Exclusões antes dele). */
export async function excluirDocumentosDe(tipo: TipoDocumento, nrDono: number): Promise<void> {
  const documentos = await documentosDe(tipo, nrDono);
  await Promise.all(documentos.map((d) => excluirDado(COLECAO_DOCUMENTO[tipo], String(d.id))));
  notificarPrefixo(prefixo(tipo));
}

/**
 * Envia o arquivo do documento: o servidor valida o tipo e o tamanho e devolve uma URL
 * assinada; o arquivo vai direto do navegador para o Storage. Devolve o caminho a gravar em ie_arquivo.
 */
export async function enviarArquivoDocumento(tipo: TipoDocumento, arquivo: File): Promise<string> {
  const { url, caminho } = await api.post<{ url: string; caminho: string }>("/api/documentos/arquivo", {
    tipo,
    nome: arquivo.name,
    tamanho: arquivo.size,
  });
  const resposta = await fetch(url, {
    method: "PUT",
    headers: { "Content-Type": arquivo.type || mimeDoDocumento(arquivo.name), "x-upsert": "false" },
    body: arquivo,
  });
  if (!resposta.ok) throw new Error(`Falha ao enviar o arquivo (${resposta.status}).`);
  return caminho;
}
