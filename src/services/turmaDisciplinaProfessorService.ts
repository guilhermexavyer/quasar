import { atualizarDado, criarDado, excluirDado, listarDados } from "@/lib/apiCliente";
import { notificarMudanca, notificarPrefixo, observar } from "@/lib/observador";
import { COLECAO_TURMA_DISCIPLINA_PROFESSOR } from "@/lib/turmaDisciplinaProfessorUtils";
import type { TurmaDisciplinaProfessor } from "@/types/turmaDisciplinaProfessor";

type SemControle<T> = Omit<T, "id" | "nr_sequencia" | "dt_criacao" | "dt_alteracao" | "ds_usuario_criacao" | "ds_usuario_alteracao">;

const assunto = (nrSeqTurmaDisciplina: number) => `${COLECAO_TURMA_DISCIPLINA_PROFESSOR}:${nrSeqTurmaDisciplina}`;

/**
 * Acompanha os professores de uma Turma x Disciplina (na hora para o que este navegador grava;
 * em até 15 segundos para o que outros usuários alteram). Retorna o cancelamento.
 */
export function observarProfessoresDaTurmaDisciplina(
  nrSeqTurmaDisciplina: number,
  aoMudar: (professores: TurmaDisciplinaProfessor[]) => void,
  aoFalhar?: (erro: unknown) => void
): () => void {
  return observar(
    assunto(nrSeqTurmaDisciplina),
    () => listarDados<TurmaDisciplinaProfessor>(COLECAO_TURMA_DISCIPLINA_PROFESSOR, { nr_seq_turma_disciplina: nrSeqTurmaDisciplina }),
    aoMudar,
    aoFalhar
  );
}

export async function criarProfessorTurmaDisciplina(
  dados: Partial<SemControle<TurmaDisciplinaProfessor>> & { nr_seq_turma_disciplina: number }
): Promise<TurmaDisciplinaProfessor> {
  const criado = await criarDado<TurmaDisciplinaProfessor>(COLECAO_TURMA_DISCIPLINA_PROFESSOR, dados);
  notificarMudanca(assunto(dados.nr_seq_turma_disciplina));
  return criado;
}

export async function atualizarProfessorTurmaDisciplina(id: string, dados: Partial<SemControle<TurmaDisciplinaProfessor>>): Promise<void> {
  const { registro } = await atualizarDado<TurmaDisciplinaProfessor>(COLECAO_TURMA_DISCIPLINA_PROFESSOR, id, dados);
  if (registro) notificarMudanca(assunto(Number(registro.nr_seq_turma_disciplina)));
}

export async function excluirProfessorTurmaDisciplina(id: string): Promise<void> {
  await excluirDado(COLECAO_TURMA_DISCIPLINA_PROFESSOR, id);
  notificarPrefixo(`${COLECAO_TURMA_DISCIPLINA_PROFESSOR}:`);
}
