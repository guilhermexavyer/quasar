export const COLECAO_TURMA_DISCIPLINA_PROFESSOR = 'turma_disciplina_professor';

/** Tipos de professor (dropdown Tipo). */
export const TIPO_PROFESSOR_OPTIONS = [
  { value: 'A', label: 'Auxiliar' },
  { value: 'E', label: 'Efetivo' },
  { value: 'S', label: 'Substituto' },
];

export function rotuloTipoProfessor(valor?: string | null): string {
  return TIPO_PROFESSOR_OPTIONS.find((o) => o.value === valor)?.label ?? '';
}
