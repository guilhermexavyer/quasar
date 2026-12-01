/** Estado das setas de navegação de uma tela de detalhe (ex.: Período letivo > Feriados). */
export interface SetasDetalhe {
  anterior: () => void;
  proxima: () => void;
  temAnterior: boolean;
  temProxima: boolean;
}

/**
 * Setas das telas abertas pelo duplo clique (ex.: Período letivo > Feriados / Etapas, Turmas x
 * Disciplinas > Professores, Equipes > Membros):
 *   - na lista da aba, navegam entre os registros pai (os períodos letivos, as equipes...);
 *   - no "Ver" de um registro da aba, navegam entre os registros da aba, na ordem da lista;
 *   - num registro novo ("Adicionar"), ficam desabilitadas.
 */
export function setasDoDetalhe<T extends { id?: string }>(opcoes: {
  /** Registros da aba na ordem da lista. */
  ordenados: T[];
  /** Formulário aberto? (Ver ou Adicionar) */
  emFormulario: boolean;
  /** id do registro aberto no Ver (ausente num registro novo). */
  abertoId?: string | null;
  /** Abre um registro da aba no formulário. */
  abrir: (registro: T) => void;
  /** Setas do registro pai. */
  pai: SetasDetalhe;
}): SetasDetalhe {
  const { ordenados, emFormulario, abertoId, abrir, pai } = opcoes;
  if (!emFormulario) return pai;
  const indice = abertoId ? ordenados.findIndex((r) => r.id === abertoId) : -1;
  if (indice < 0) return { anterior: () => {}, proxima: () => {}, temAnterior: false, temProxima: false };
  return {
    anterior: () => { const alvo = ordenados[indice - 1]; if (alvo) abrir(alvo); },
    proxima: () => { const alvo = ordenados[indice + 1]; if (alvo) abrir(alvo); },
    temAnterior: indice > 0,
    temProxima: indice < ordenados.length - 1,
  };
}
