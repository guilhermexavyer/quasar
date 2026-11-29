"use client";

import { useEffect, useRef, useState } from "react";
import LoadingModal from "@/components/ui/LoadingModal";
import { definirMostrarTodosOsRegistros } from "@/lib/paginacaoPersistida";
import { baixarPlanilhaDaLista, encontrarTabelaDaTela, lembrarTabelaClicada, lerTabela, modalAberto, nomeDaTela } from "@/lib/exportarLista";

/** Espera o React aplicar a mudança na tela (render + layout) antes de ler a tabela. */
const proximoQuadro = () => new Promise<void>((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));

/**
 * Atalho Ctrl+E em qualquer tela de registros: pergunta "Deseja exportar a lista?" e, no
 * Sim, baixa a planilha da lista na tela — colunas na posição e ordenação atuais, com o filtro
 * aplicado e todos os registros (não só a página). Sem lista na tela ou com um modal aberto,
 * o atalho não faz nada.
 */
export default function ExportarListaAtalho({ onMensagem }: { onMensagem: (mensagem: string) => void }) {
  const [confirmando, setConfirmando] = useState(false);
  const [exportando, setExportando] = useState(false);
  const alvoRef = useRef<HTMLTableElement | null>(null);
  const simRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    function onPointerDown(e: PointerEvent) {
      lembrarTabelaClicada(e.target);
    }
    function onKeyDown(e: KeyboardEvent) {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== "e") return;
      if (modalAberto()) return;
      const tabela = encontrarTabelaDaTela();
      if (!tabela) return;
      // Ctrl+E do navegador (barra de pesquisa) não abre.
      e.preventDefault();
      alvoRef.current = tabela;
      setConfirmando(true);
    }
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  useEffect(() => {
    if (!confirmando) return;
    simRef.current?.focus();
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setConfirmando(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [confirmando]);

  async function exportar() {
    setConfirmando(false);
    setExportando(true);
    try {
      // Todos os registros na tela (sem paginação) enquanto a tabela é lida.
      definirMostrarTodosOsRegistros(true);
      await proximoQuadro();
      await proximoQuadro();
      const tabela = alvoRef.current?.isConnected ? alvoRef.current : encontrarTabelaDaTela();
      if (!tabela) throw new Error("Lista não encontrada.");
      const { colunas, linhas } = lerTabela(tabela);
      const nome = nomeDaTela(tabela);
      definirMostrarTodosOsRegistros(false);
      baixarPlanilhaDaLista(nome, colunas, linhas);
      onMensagem("Lista exportada com sucesso!");
    } catch {
      onMensagem("Erro ao exportar a lista.");
    } finally {
      definirMostrarTodosOsRegistros(false);
      alvoRef.current = null;
      setExportando(false);
    }
  }

  return (
    <>
      {confirmando && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4 py-6">
          <div className="absolute inset-0 bg-black/40" onClick={() => setConfirmando(false)} />
          <div className="relative w-full max-w-[420px] bg-white modal-dark p-0 shadow-xl shadow-black/20">
            <div className="flex items-center justify-between bg-[#ccc] px-[15px]">
              <h2 className="text-base font-semibold" style={{ color: "#000" }}>Exportar lista</h2>
              <button type="button" onClick={() => setConfirmando(false)} className="inline-flex h-9 items-center justify-center rounded-[3px] text-slate-700 transition cursor-pointer p-0" aria-label="Fechar">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6 6 18" /><path d="M6 6l12 12" /></svg>
              </button>
            </div>
            <div className="px-[15px] pt-[15px]">
              <p className="text-sm text-slate-900">Deseja exportar a lista?</p>
            </div>
            <div className="flex justify-end gap-2 px-[15px] pt-20 pb-[15px]">
              <button type="button" onClick={() => setConfirmando(false)} className="px-4 py-2.5 text-sm text-black transition rounded-[3px] border-b button-cancel cursor-pointer min-w-[96px] justify-center" style={{ backgroundColor: "#bdbdbd", borderBottomColor: "#000" }}>Não</button>
              <button ref={simRef} type="button" onClick={() => { void exportar(); }} className="px-4 py-2.5 text-sm text-white transition rounded-[3px] border-b button-save cursor-pointer min-w-[96px] justify-center" style={{ backgroundColor: "#003056", borderBottomColor: "#000" }}>Sim</button>
            </div>
          </div>
        </div>
      )}
      <LoadingModal open={exportando} message="Exportando..." />
    </>
  );
}
