import { NextResponse, type NextRequest } from "next/server";
import { exigirPermissaoDaFuncao } from "@/lib/server/acesso";
import { corpo, erro, rota } from "@/lib/server/http";
import { PERMISSAO_DOCUMENTO } from "@/lib/documentoUtils";
import { assinarEnvioDocumento, ehTipoDocumento, tipoDoCaminho, urlDeDownloadDocumento, VALIDADE_VISUALIZACAO_SEGUNDOS } from "@/lib/server/storageDocumentos";

/**
 * Documentos de Pessoas e Relacionamentos > Alunos e Colaboradores (aba Documentos).
 *   POST { tipo, nome, tamanho } → { url, caminho }: valida o tipo e o tamanho do arquivo e devolve
 *        a URL assinada para o navegador enviá-lo (PUT) direto ao Storage.
 *   GET ?caminho=...&baixar=1 → redireciona para uma URL assinada de validade curta.
 *   GET ?caminho=...&visualizar=1 → { url }: URL assinada de 10 minutos para o visualizador de
 *        documentos do Google (que busca o arquivo de fora, sem a sessão do usuário).
 * Exigem sessão e a permissão de documentos do aluno ou do colaborador.
 */
export async function POST(request: NextRequest) {
  return rota(request, async (sessao) => {
    const { tipo, nome, tamanho } = await corpo(request);
    if (!ehTipoDocumento(tipo)) return erro("Tipo de documento inválido", 400);
    await exigirPermissaoDaFuncao(sessao, "pessoaFisica", PERMISSAO_DOCUMENTO[tipo]);
    return NextResponse.json(await assinarEnvioDocumento(tipo, String(nome ?? ""), Number(tamanho)));
  });
}

export async function GET(request: NextRequest) {
  return rota(request, async (sessao) => {
    const caminho = (request.nextUrl.searchParams.get("caminho") ?? "").trim().replace(/^\/+/, "");
    const tipo = tipoDoCaminho(caminho);
    if (!tipo) return erro("Caminho inválido", 400);
    await exigirPermissaoDaFuncao(sessao, "pessoaFisica", PERMISSAO_DOCUMENTO[tipo]);
    if (request.nextUrl.searchParams.get("visualizar") === "1") {
      const url = await urlDeDownloadDocumento(caminho, false, VALIDADE_VISUALIZACAO_SEGUNDOS);
      if (!url) return erro("Arquivo não encontrado", 404);
      return NextResponse.json({ url }, { headers: { "Cache-Control": "no-store" } });
    }
    const url = await urlDeDownloadDocumento(caminho, request.nextUrl.searchParams.get("baixar") === "1");
    if (!url) return erro("Arquivo não encontrado", 404);
    return NextResponse.redirect(url, { status: 302, headers: { "Cache-Control": "no-store" } });
  });
}
