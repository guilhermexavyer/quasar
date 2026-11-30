import { api } from "@/lib/apiCliente";
import { createCadastroGeralService } from "@/services/cadastroGeralService";
import type { PlanoAula } from "@/types/planoAula";

const service = createCadastroGeralService<PlanoAula>("plano_aula", "plano_aula_sequence");

export const obterPlanosAula = service.obterTodos;
export const excluirPlanoAula = service.excluir;

/** Resultado da geração, por Turma x Disciplina. */
export interface ResultadoGeracaoPlanoAula {
  nr_seq_turma_disciplina: number;
  gerados: number;
  existentes: number;
  motivo?: string;
}

/**
 * Gera os planos de aula das Turmas x Disciplinas (menu de contexto "Gerar plano de aula"),
 * no servidor: uma aula para cada dia do período letivo com horário de aula.
 * `tiposFeriadoSemAula`: tipos de feriado (E, M, N) cujos dias ficam sem plano de aula.
 */
export function gerarPlanosAula(turmasDisciplinas: number[], tiposFeriadoSemAula: string[]) {
  return api.post<{ gerados: number; resultados: ResultadoGeracaoPlanoAula[] }>("/api/planos-aula/gerar", { turmasDisciplinas, tiposFeriadoSemAula });
}
