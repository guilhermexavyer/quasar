import { NextResponse, type NextRequest } from "next/server";
import { exigirPermissaoDaFuncao } from "@/lib/server/acesso";
import { ErroValidacao } from "@/lib/server/esquema";
import { corpo, rota } from "@/lib/server/http";
import { executarAcaoCopia } from "@/lib/server/regrasCopia";

/**
 * Ações do menu de contexto de Controle de Cópias (src/lib/copiaFluxo.ts).
 * Corpo: { colecao: "solicitacao_copia" | "copia", nr: number, acao: string }.
 *   Solicitações: cancelar, negar, assumir (gera a cópia), confirmar_recebimento.
 *   Cópias: andamento, impresso, entregar (a solicitação de origem acompanha).
 * Exige a permissão da ação; tudo numa só transação, com auditoria.
 * Resposta: { solicitacao?, copia? } (registros atualizados/criados).
 */
export async function POST(request: NextRequest) {
  return rota(request, async (sessao) => {
    const dados = await corpo(request);
    const colecao = dados.colecao === "solicitacao_copia" || dados.colecao === "copia" ? dados.colecao : null;
    if (!colecao) throw new ErroValidacao("Coleção inválida.");
    const nr = Number(dados.nr);
    if (!Number.isSafeInteger(nr) || nr < 1) throw new ErroValidacao("Registro inválido.");
    const resultado = await executarAcaoCopia(sessao, colecao, nr, String(dados.acao ?? ""), (permissao) =>
      exigirPermissaoDaFuncao(sessao, "controleCopias", permissao)
    );
    return NextResponse.json(resultado);
  });
}
