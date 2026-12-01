import { api, obterPerfilEmUso } from "@/lib/apiCliente";
import { createCadastroGeralService } from "@/services/cadastroGeralService";
import type { PlanoAula } from "@/types/planoAula";

const service = createCadastroGeralService<PlanoAula>("plano_aula", "plano_aula_sequence");

export const obterPlanosAula = service.obterTodos;
export const excluirPlanoAula = service.excluir;

/** Resultado da geração, por Turma x Disciplina. */
export interface ResultadoGeracaoPlanoAula {
  nr_seq_turma_disciplina: number;
  gerados: number;
  /** Planos do período que foram substituídos. */
  substituidos: number;
  motivo?: string;
}

export interface ParametrosGeracaoPlanoAula {
  turmasDisciplinas: number[];
  /** Horários escolhidos (cada um com o seu dia da semana). */
  horarios: number[];
  /** Período da geração (DD/MM/AAAA). */
  dtInicial: string;
  dtFinal: string;
  /** Tipos de feriado (E, M, N) marcados em "Gerar plano em feriado ...": os dias desses feriados têm plano. */
  tiposFeriadoComAula: string[];
}

/**
 * Gera os planos de aula das Turmas x Disciplinas (menu de contexto "Gerar plano de aula"),
 * no servidor: uma aula para cada dia do período que cai no dia da semana de um dos horários.
 * Os planos que já existiam no período são substituídos.
 */
export function gerarPlanosAula(parametros: ParametrosGeracaoPlanoAula) {
  return api.post<{ gerados: number; resultados: ResultadoGeracaoPlanoAula[] }>("/api/planos-aula/gerar", { ...parametros, perfil: obterPerfilEmUso() });
}
