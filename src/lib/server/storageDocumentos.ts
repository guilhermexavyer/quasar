import "server-only";
import { randomUUID } from "node:crypto";
import { ErroValidacao } from "@/lib/server/esquema";
import { query } from "@/lib/db";
import { extensaoDoArquivo, extensoesPermitidasCopia } from "@/lib/copiaArquivoUtils";
import { PARAMETRO_TIPOS_ARQUIVO_DOCUMENTO, TAMANHO_MAXIMO_DOCUMENTO, type TipoDocumento } from "@/lib/documentoUtils";

/**
 * Documentos de Alunos e Colaboradores no Supabase Storage (bucket privado "documentos"),
 * acessado só pelo servidor com a service role — o mesmo esquema dos arquivos de Cópias:
 * o envio vai direto do navegador para o Storage por uma URL assinada de envio e o download
 * redireciona para uma URL assinada de validade curta. O bucket é criado na primeira vez.
 *
 * Caminho no bucket: "<aluno|colaborador>/<uuid>/<nome do arquivo>".
 */
const BUCKET = "documentos";
const VALIDADE_DOWNLOAD_SEGUNDOS = 60;
/** Link entregue ao visualizador de documentos do Google (ele busca o arquivo de fora, sem a sessão). */
export const VALIDADE_VISUALIZACAO_SEGUNDOS = 10 * 60;
const TIPOS: TipoDocumento[] = ["aluno", "colaborador"];

function config() {
  const url = process.env.SUPABASE_URL?.replace(/\/$/, "");
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !chave) throw new Error("SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY precisam estar configuradas.");
  return { base: `${url}/storage/v1`, cabecalhos: { apikey: chave, Authorization: `Bearer ${chave}` } };
}

function codificar(caminho: string): string {
  return caminho.split("/").map(encodeURIComponent).join("/");
}

async function exigirOk(resposta: Response, acao: string): Promise<Response> {
  if (!resposta.ok) {
    const texto = await resposta.text().catch(() => "");
    throw new Error(`Storage documentos (${acao}): ${resposta.status} ${texto.slice(0, 200)}`);
  }
  return resposta;
}

const globalBucket = globalThis as unknown as { __quasarBucketDocumentos?: Promise<void> };

/** Cria o bucket privado "documentos" se ainda não existir (uma vez por instância). */
function garantirBucket(): Promise<void> {
  if (!globalBucket.__quasarBucketDocumentos) {
    globalBucket.__quasarBucketDocumentos = (async () => {
      const { base, cabecalhos } = config();
      const existe = await fetch(`${base}/bucket/${BUCKET}`, { headers: cabecalhos, cache: "no-store" });
      if (existe.ok) return;
      const criado = await fetch(`${base}/bucket`, {
        method: "POST",
        headers: { ...cabecalhos, "Content-Type": "application/json" },
        body: JSON.stringify({ id: BUCKET, name: BUCKET, public: false, file_size_limit: TAMANHO_MAXIMO_DOCUMENTO }),
      });
      // Outra instância pode ter criado ao mesmo tempo.
      if (!criado.ok && !/exists|Duplicate/i.test(await criado.clone().text())) await exigirOk(criado, "criar bucket");
    })().catch((e) => {
      globalBucket.__quasarBucketDocumentos = undefined;
      throw e;
    });
  }
  return globalBucket.__quasarBucketDocumentos;
}

/** Nome aceito pelo Storage (sem acentos, só caracteres seguros), mantendo a extensão. */
function nomeSeguro(nome: string): string {
  const limpo = nome
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[^A-Za-z0-9 ._()\-]/g, "_")
    .replace(/\s+/g, " ")
    .trim();
  const ext = extensaoDoArquivo(limpo);
  const base = (ext ? limpo.slice(0, -(ext.length + 1)) : limpo).replace(/^[.\s]+/, "").slice(0, 150) || "arquivo";
  return ext ? `${base}.${ext}` : base;
}

export function ehTipoDocumento(valor: unknown): valor is TipoDocumento {
  return TIPOS.includes(valor as TipoDocumento);
}

/** Tipo (aluno/colaborador) de um caminho válido de documento, ou null. */
export function tipoDoCaminho(valor: string): TipoDocumento | null {
  const v = String(valor ?? "").trim().replace(/^\/+/, "");
  if (v.includes("..") || /[\\\x00-\x1f]/.test(v)) return null;
  const partes = v.split("/");
  if (partes.length !== 3 || !ehTipoDocumento(partes[0]) || !/^[0-9a-f-]{36}$/.test(partes[1]) || !partes[2]) return null;
  return partes[0];
}

/** Extensões permitidas pelo parâmetro "Tipos de arquivo para anexo" de Alunos/Colaboradores. */
async function extensoesPermitidas(tipo: TipoDocumento): Promise<string[]> {
  const { rows } = await query<{ ds_regra: string | null }>(`select ds_regra from ${PARAMETRO_TIPOS_ARQUIVO_DOCUMENTO[tipo]} where nr_sequencia = 1`);
  return extensoesPermitidasCopia(rows.length === 0 ? null : rows[0].ds_regra ?? "");
}

/** Valida o arquivo e devolve a URL assinada para o navegador enviá-lo (PUT) e o caminho a gravar em ie_arquivo. */
export async function assinarEnvioDocumento(tipo: TipoDocumento, nome: string, tamanho: number): Promise<{ url: string; caminho: string }> {
  const n = String(nome ?? "").trim();
  if (!n || n.length > 255) throw new ErroValidacao("Nome de arquivo inválido.");
  const ext = extensaoDoArquivo(n);
  const permitidas = await extensoesPermitidas(tipo);
  if (!ext || !permitidas.includes(ext)) {
    throw new ErroValidacao(
      permitidas.length === 0
        ? "Nenhum tipo de arquivo está liberado em Pessoas e Relacionamentos > Parâmetros."
        : `Tipo de arquivo não permitido. Aceitos: ${permitidas.map((e) => `.${e}`).join(", ")}`
    );
  }
  if (!Number.isFinite(tamanho) || tamanho <= 0) throw new ErroValidacao("Arquivo vazio.");
  if (tamanho > TAMANHO_MAXIMO_DOCUMENTO) {
    throw new ErroValidacao(`O arquivo deve ter no máximo ${TAMANHO_MAXIMO_DOCUMENTO / 1024 / 1024} MB.`);
  }
  await garantirBucket();
  const caminho = `${tipo}/${randomUUID()}/${nomeSeguro(n)}`;
  const { base, cabecalhos } = config();
  const resposta = await exigirOk(
    await fetch(`${base}/object/upload/sign/${BUCKET}/${codificar(caminho)}`, {
      method: "POST",
      headers: { ...cabecalhos, "Content-Type": "application/json" },
      body: "{}",
      cache: "no-store",
    }),
    "assinar envio"
  );
  const { url } = (await resposta.json()) as { url: string };
  return { url: `${base}${url.startsWith("/") ? "" : "/"}${url}`, caminho };
}

/** URL assinada (curta) para baixar ou abrir o arquivo; null se não existe. */
export async function urlDeDownloadDocumento(caminho: string, baixar: boolean, validadeSegundos = VALIDADE_DOWNLOAD_SEGUNDOS): Promise<string | null> {
  const { base, cabecalhos } = config();
  const resposta = await fetch(`${base}/object/sign/${BUCKET}/${codificar(caminho)}`, {
    method: "POST",
    headers: { ...cabecalhos, "Content-Type": "application/json" },
    body: JSON.stringify({ expiresIn: validadeSegundos }),
    cache: "no-store",
  });
  if (resposta.status === 400 || resposta.status === 404) return null;
  await exigirOk(resposta, "assinar download");
  const { signedURL } = (await resposta.json()) as { signedURL: string };
  const nome = caminho.slice(caminho.lastIndexOf("/") + 1);
  const sufixo = baixar ? `&download=${encodeURIComponent(nome)}` : "";
  return `${base}${signedURL.startsWith("/") ? "" : "/"}${signedURL}${sufixo}`;
}
