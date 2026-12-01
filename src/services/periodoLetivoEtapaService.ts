import { atualizarDado, criarDado, excluirDado, listarDados } from "@/lib/apiCliente";
import { notificarMudanca, notificarPrefixo, observar } from "@/lib/observador";
import { COLECAO_PERIODO_LETIVO_ETAPA } from "@/lib/periodoLetivoEtapaUtils";
import type { PeriodoLetivoEtapa } from "@/types/periodoLetivoEtapa";

type SemControle<T> = Omit<T, "id" | "nr_sequencia" | "dt_criacao" | "dt_alteracao" | "ds_usuario_criacao" | "ds_usuario_alteracao">;

const assunto = (nrSeqPeriodoLetivo: number) => `${COLECAO_PERIODO_LETIVO_ETAPA}:${nrSeqPeriodoLetivo}`;

/** Etapas de um período letivo. */
export function obterEtapasDoPeriodo(nrSeqPeriodoLetivo: number): Promise<PeriodoLetivoEtapa[]> {
  return listarDados<PeriodoLetivoEtapa>(COLECAO_PERIODO_LETIVO_ETAPA, { nr_seq_periodo_letivo: nrSeqPeriodoLetivo });
}

/**
 * Acompanha as etapas de um período letivo (na hora para o que este navegador grava; em até
 * 15 segundos para o que outros usuários alteram). Retorna o cancelamento.
 */
export function observarEtapasDoPeriodo(
  nrSeqPeriodoLetivo: number,
  aoMudar: (etapas: PeriodoLetivoEtapa[]) => void,
  aoFalhar?: (erro: unknown) => void
): () => void {
  return observar(assunto(nrSeqPeriodoLetivo), () => obterEtapasDoPeriodo(nrSeqPeriodoLetivo), aoMudar, aoFalhar);
}

export async function criarEtapa(dados: Partial<SemControle<PeriodoLetivoEtapa>> & { nr_seq_periodo_letivo: number }): Promise<PeriodoLetivoEtapa> {
  const criado = await criarDado<PeriodoLetivoEtapa>(COLECAO_PERIODO_LETIVO_ETAPA, dados);
  notificarMudanca(assunto(dados.nr_seq_periodo_letivo));
  return criado;
}

export async function atualizarEtapa(id: string, dados: Partial<SemControle<PeriodoLetivoEtapa>>): Promise<void> {
  const { registro } = await atualizarDado<PeriodoLetivoEtapa>(COLECAO_PERIODO_LETIVO_ETAPA, id, dados);
  if (registro) notificarMudanca(assunto(Number(registro.nr_seq_periodo_letivo)));
}

export async function excluirEtapa(id: string): Promise<void> {
  await excluirDado(COLECAO_PERIODO_LETIVO_ETAPA, id);
  notificarPrefixo(`${COLECAO_PERIODO_LETIVO_ETAPA}:`);
}

/** Exclui todas as etapas de um período letivo (usado ao excluir o período). */
export async function excluirEtapasDoPeriodo(nrSeqPeriodoLetivo: number): Promise<void> {
  const etapas = await obterEtapasDoPeriodo(nrSeqPeriodoLetivo);
  await Promise.all(etapas.map((e) => excluirDado(COLECAO_PERIODO_LETIVO_ETAPA, String(e.id))));
  notificarMudanca(assunto(nrSeqPeriodoLetivo));
}
