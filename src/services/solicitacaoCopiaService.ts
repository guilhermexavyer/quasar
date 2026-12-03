import { api } from "@/lib/apiCliente";
import type { AcaoCopia, AcaoSolicitacao } from "@/lib/copiaFluxo";
import { createCadastroGeralService } from "@/services/cadastroGeralService";
import type { Copia } from "@/types/copia";
import type { SolicitacaoCopia } from "@/types/solicitacaoCopia";

const service = createCadastroGeralService<SolicitacaoCopia>("solicitacao_copia", "solicitacao_copia_sequence");

export const obterSolicitacoesCopia = service.obterTodos;
export const criarSolicitacaoCopia = service.criar;
export const atualizarSolicitacaoCopia = service.atualizar;
export const excluirSolicitacaoCopia = service.excluir;

/**
 * Ação do menu de contexto de Controle de Cópias (Solicitações: cancelar, negar, assumir,
 * confirmar_recebimento; Cópias: andamento, impresso, entregar). O servidor confere a permissão e
 * o status e grava tudo numa só transação.
 */
export async function executarAcaoControleCopias(
  colecao: "solicitacao_copia" | "copia", nr: number, acao: AcaoSolicitacao | AcaoCopia
): Promise<{ solicitacao?: SolicitacaoCopia | null; copia?: Copia | null }> {
  return api.post<{ solicitacao?: SolicitacaoCopia | null; copia?: Copia | null }>("/api/copias/acao", { colecao, nr, acao });
}
