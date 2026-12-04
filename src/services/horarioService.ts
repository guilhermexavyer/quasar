import { atualizarDado, criarDado, excluirDado, listarDados } from "@/lib/apiCliente";
import { notificarMudanca, notificarPrefixo, observar } from "@/lib/observador";
import { COLECAO_CURSO_HORARIO } from "@/lib/horarioUtils";
import type { Horario } from "@/types/horario";

type SemControle<T> = Omit<T, "id" | "nr_sequencia" | "dt_criacao" | "dt_alteracao" | "ds_usuario_criacao" | "ds_usuario_alteracao">;

/** Assunto observado: os horários de um curso, ou todos ("*", usado pelo plano de aula). */
const assunto = (nrSeqCurso: number | "*") => `${COLECAO_CURSO_HORARIO}:${nrSeqCurso}`;

/** Horários de todos os cursos (plano de aula: descrições e geração). */
export function obterHorarios(): Promise<Horario[]> {
  return listarDados<Horario>(COLECAO_CURSO_HORARIO);
}

/** Horários de um curso. */
export function obterHorariosDoCurso(nrSeqCurso: number): Promise<Horario[]> {
  return listarDados<Horario>(COLECAO_CURSO_HORARIO, { nr_seq_curso: nrSeqCurso });
}

/**
 * Acompanha os horários de um curso (na hora para o que este navegador grava; em até
 * 15 segundos para o que outros usuários alteram). Retorna o cancelamento.
 */
export function observarHorariosDoCurso(
  nrSeqCurso: number,
  aoMudar: (horarios: Horario[]) => void,
  aoFalhar?: (erro: unknown) => void
): () => void {
  return observar(assunto(nrSeqCurso), () => obterHorariosDoCurso(nrSeqCurso), aoMudar, aoFalhar);
}

/** Acompanha os horários de todos os cursos. */
export function observarHorarios(aoMudar: (horarios: Horario[]) => void, aoFalhar?: (erro: unknown) => void): () => void {
  return observar(assunto("*"), obterHorarios, aoMudar, aoFalhar);
}

function notificar(nrSeqCurso?: number) {
  if (nrSeqCurso !== undefined) notificarMudanca(assunto(nrSeqCurso));
  notificarMudanca(assunto("*"));
}

export async function criarHorario(dados: Partial<SemControle<Horario>> & { nr_seq_curso: number }): Promise<Horario> {
  const criado = await criarDado<Horario>(COLECAO_CURSO_HORARIO, dados);
  notificar(dados.nr_seq_curso);
  return criado;
}

export async function atualizarHorario(id: string, dados: Partial<SemControle<Horario>>): Promise<void> {
  const { registro } = await atualizarDado<Horario>(COLECAO_CURSO_HORARIO, id, dados);
  notificar(registro ? Number(registro.nr_seq_curso) : undefined);
}

export async function excluirHorario(id: string): Promise<void> {
  await excluirDado(COLECAO_CURSO_HORARIO, id);
  notificarPrefixo(`${COLECAO_CURSO_HORARIO}:`);
}

/** Exclui todos os horários de um curso (usado ao excluir o curso). */
export async function excluirHorariosDoCurso(nrSeqCurso: number): Promise<void> {
  const horarios = await obterHorariosDoCurso(nrSeqCurso);
  for (const h of horarios) await excluirDado(COLECAO_CURSO_HORARIO, String(h.id));
  notificar(nrSeqCurso);
}
