import { NextResponse, type NextRequest } from "next/server";
import { exigirPermissaoDaFuncao, temPermissaoDaFuncao } from "@/lib/server/acesso";
import type { Sessao } from "@/lib/server/sessao";
import { corpo, erro, rota } from "@/lib/server/http";
import { assinarEnvio, caminhoValido, urlDeDownload } from "@/lib/server/storageCopias";

/**
 * Arquivos de Controle de Cópias > Cópias.
 *   POST { nome, tamanho } → { url, caminho }: valida o tipo (parâmetro da função) e o tamanho e
 *        devolve a URL assinada para o navegador enviar o arquivo (PUT) direto ao Storage.
 *   GET ?caminho=...&baixar=1 → redireciona para uma URL assinada de validade curta.
 *   GET ?caminho=...&visualizar=1 → { url }: URL assinada de 10 minutos para o visualizador de
 *        documentos do Google (que busca o arquivo de fora, sem a sessão do usuário).
 * Exigem sessão e acesso a Cópias ou a Solicitações (o arquivo da solicitação vai para a cópia).
 */
async function exigirAcessoAosArquivos(sessao: Sessao) {
  if (await temPermissaoDaFuncao(sessao, "controleCopias", "acessar_solicitacoes")) return;
  await exigirPermissaoDaFuncao(sessao, "controleCopias", "acessar_copias");
}

export async function POST(request: NextRequest) {
  return rota(request, async (sessao) => {
    await exigirAcessoAosArquivos(sessao);
    const { nome, tamanho } = await corpo(request);
    return NextResponse.json(await assinarEnvio(String(nome ?? ""), Number(tamanho)));
  });
}

export async function GET(request: NextRequest) {
  return rota(request, async (sessao) => {
    await exigirAcessoAosArquivos(sessao);
    const caminho = caminhoValido(request.nextUrl.searchParams.get("caminho") ?? "");
    if (!caminho) return erro("Caminho inválido", 400);
    if (request.nextUrl.searchParams.get("visualizar") === "1") {
      const publica = await urlDeDownload(caminho, false, 10 * 60);
      if (!publica) return erro("Arquivo não encontrado", 404);
      return NextResponse.json({ url: publica }, { headers: { "Cache-Control": "no-store" } });
    }
    const url = await urlDeDownload(caminho, request.nextUrl.searchParams.get("baixar") === "1");
    if (!url) return erro("Arquivo não encontrado", 404);
    return NextResponse.redirect(url, { status: 302, headers: { "Cache-Control": "no-store" } });
  });
}
