"use client";

import { useContext, useEffect, useRef, useState } from "react";
import { lerEstadoPersistido, useOrdenacaoPersistida } from "@/lib/ordenacaoPersistida";
import { SecaoPaginacaoContext } from "@/lib/paginacaoPersistida";

/** Valor guardado quando o formulário aberto é de um registro novo ("Adicionar"). */
const NOVO = "__novo__";

interface Salvo {
  /** Registro "pai" da tela (ex.: o aluno dos responsáveis); "" quando não há. */
  escopo: string;
  /** id do registro aberto, ou NOVO. */
  id: string;
}

interface Opcoes<T extends { id?: string }> {
  /** Identifica o formulário dentro da função (ex.: "form.alunos", "aluno.responsavel"). */
  chave: string;
  /** Função do menu lateral; fora do SecaoPaginacaoContext (listas da própria página) é obrigatória. */
  secao?: string;
  /** Registro pai (ex.: id do aluno) ou opção do dropdown: o salvo só é reaberto no mesmo. */
  escopo?: string;
  /** O que está aberto agora: undefined = nada (lista); null = registro novo; string = id. */
  abertoId: string | null | undefined;
  registros: T[];
  /** A tela certa está na frente (os registros podem ainda estar carregando). */
  pronto: boolean;
  /** Reabre o registro (null = formulário de registro novo). */
  reabrir: (registro: T | null) => void;
  /**
   * Tela montada para um pai fixo (ex.: os responsáveis de um aluno): um salvo de outro pai é
   * descartado na montagem (senão voltaria a abrir ao retornar àquele pai).
   */
  paiFixo?: boolean;
}

/**
 * F5 na mesma tela: guarda (por aba do navegador, junto da ordenação das tabelas) qual registro
 * está aberto no formulário — o "Ver", o "Adicionar" ou um formulário dentro de uma tela de
 * duplo clique — e, depois da recarga, reabre esse registro assim que a lista dele chega do
 * servidor (com as informações atualizadas). O salvo volta ao padrão quando a função é fechada
 * (X no menu lateral) ou no Sair, como a ordenação. Se o registro não existir mais, fica a lista.
 */
export function useRegistroAbertoPersistido<T extends { id?: string }>({
  chave, secao, escopo = "", abertoId, registros, pronto, reabrir, paiFixo = false,
}: Opcoes<T>): void {
  const secaoDoContexto = useContext(SecaoPaginacaoContext);
  const secaoFinal = secao ?? secaoDoContexto;
  const [salvo, setSalvo] = useOrdenacaoPersistida<Salvo | null>(chave, null, secaoFinal);
  // Na montagem, lê o salvo direto do store (na hidratação o hook ainda devolve o padrão).
  const [inicial] = useState<Salvo | null>(() => {
    if (typeof window === "undefined") return null;
    const lido = (lerEstadoPersistido(`${secaoFinal}::${chave}`) as Salvo | null | undefined) ?? null;
    return lido && paiFixo && lido.escopo !== escopo ? null : lido;
  });
  /** Registro a reabrir depois da recarga (null = nada pendente). */
  const pendente = useRef<Salvo | null>(inicial);

  // Grava o que está aberto. Enquanto a reabertura está pendente, a lista ainda na tela não apaga o salvo.
  useEffect(() => {
    if (abertoId === undefined && pendente.current) return;
    if (abertoId !== undefined) pendente.current = null;
    const novo: Salvo | null = abertoId === undefined ? null : { escopo, id: abertoId ?? NOVO };
    if (JSON.stringify(novo) !== JSON.stringify(salvo)) setSalvo(novo);
  }, [abertoId, escopo, salvo, setSalvo]);

  // Reabre assim que der (a tela certa na frente, o mesmo pai e, para um registro salvo, a lista carregada).
  useEffect(() => {
    const p = pendente.current;
    if (!p || !pronto || p.escopo !== escopo) return;
    if (p.id === NOVO) {
      pendente.current = null;
      reabrir(null);
      return;
    }
    const registro = registros.find((r) => r.id === p.id);
    if (!registro) return;
    pendente.current = null;
    reabrir(registro);
  });
}

