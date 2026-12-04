import { atualizarDado, criarDado, excluirDado, listarDados } from "@/lib/apiCliente";
import { notificarMudanca, notificarPrefixo, observar } from "@/lib/observador";
import type { ColaboradorCoordenador } from "@/types/colaboradorCoordenador";

/** Tabela do que o coordenador lidera (Colaboradores > Coordenador). */
export const COLECAO_COLABORADOR_COORDENADOR = "colaborador_coordenador";

type Dados = Partial<Pick<ColaboradorCoordenador, "nr_seq_curso" | "nr_seq_equipe">>;

const assunto = (nrSeqColaborador: number) => `${COLECAO_COLABORADOR_COORDENADOR}:${nrSeqColaborador}`;

/** O que um colaborador coordena (cursos e equipes). */
export function obterCoordenacoesDoColaborador(nrSeqColaborador: number): Promise<ColaboradorCoordenador[]> {
  return listarDados<ColaboradorCoordenador>(COLECAO_COLABORADOR_COORDENADOR, { nr_seq_colaborador: nrSeqColaborador });
}

/**
 * Acompanha o que o colaborador coordena (na hora para o que este navegador grava; em até
 * 15 segundos para o que outros usuários alteram). Retorna o cancelamento.
 */
export function observarCoordenacoesDoColaborador(
  nrSeqColaborador: number,
  aoMudar: (lista: ColaboradorCoordenador[]) => void,
  aoFalhar?: (erro: unknown) => void
): () => void {
  return observar(assunto(nrSeqColaborador), () => obterCoordenacoesDoColaborador(nrSeqColaborador), aoMudar, aoFalhar);
}

export async function criarCoordenacao(nrSeqColaborador: number, dados: Dados): Promise<ColaboradorCoordenador> {
  const criado = await criarDado<ColaboradorCoordenador>(COLECAO_COLABORADOR_COORDENADOR, { ...dados, nr_seq_colaborador: nrSeqColaborador });
  notificarMudanca(assunto(nrSeqColaborador));
  return criado;
}

export async function atualizarCoordenacao(id: string, dados: Dados): Promise<void> {
  await atualizarDado<ColaboradorCoordenador>(COLECAO_COLABORADOR_COORDENADOR, id, dados);
  notificarPrefixo(`${COLECAO_COLABORADOR_COORDENADOR}:`);
}

export async function excluirCoordenacao(id: string): Promise<void> {
  await excluirDado(COLECAO_COLABORADOR_COORDENADOR, id);
  notificarPrefixo(`${COLECAO_COLABORADOR_COORDENADOR}:`);
}

/** Exclui tudo o que o colaborador coordena (usado ao excluir o colaborador). */
export async function excluirCoordenacoesDoColaborador(nrSeqColaborador: number): Promise<void> {
  const lista = await obterCoordenacoesDoColaborador(nrSeqColaborador);
  for (const c of lista) await excluirDado(COLECAO_COLABORADOR_COORDENADOR, String(c.id));
  notificarMudanca(assunto(nrSeqColaborador));
}
