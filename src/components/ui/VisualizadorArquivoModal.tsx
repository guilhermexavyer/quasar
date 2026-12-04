"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import LoadingModal from "@/components/ui/LoadingModal";
import VisualizadorImagem, { EXTENSOES_VISUALIZADOR_IMAGEM } from "@/components/ui/VisualizadorImagem";
import { extensaoDoArquivo } from "@/lib/copiaArquivoUtils";

interface VisualizadorArquivoModalProps {
  /** Título do modal (descrição do registro). */
  titulo: string;
  /** Nome do arquivo (usado quando não há título). */
  nome: string;
  /**
   * Link público temporário do arquivo (URL assinada do Storage). O visualizador do Google busca
   * o arquivo dos servidores dele, sem a sessão do usuário, por isso não serve a rota do sistema.
   */
  obterUrlPublica: () => Promise<string>;
  /** Endereço do sistema que entrega o arquivo (com a sessão): usado pelo visualizador de imagens. */
  urlArquivo: string;
  /** Endereço que baixa o arquivo (botão Baixar). */
  urlBaixar: string;
  onClose: () => void;
}

/** Visualizador de documentos do Google (PDF, Word, Excel, PowerPoint, texto...). */
function urlDoVisualizadorGoogle(urlArquivo: string): string {
  return `https://docs.google.com/viewer?embedded=true&url=${encodeURIComponent(urlArquivo)}`;
}

/**
 * Pré-visualização de arquivos do sistema (clipe das listas: Imagens, Cópias e Documentos de
 * Alunos/Colaboradores): documentos pelo visualizador de documentos do Google; imagens pelo
 * visualizador de imagens do sistema, no mesmo visual (o do Google não mostra imagens). O que não
 * puder ser exibido fica com a mensagem do visualizador, e o usuário usa o "Baixar".
 */
export default function VisualizadorArquivoModal({ titulo, nome, obterUrlPublica, urlArquivo, urlBaixar, onClose }: VisualizadorArquivoModalProps) {
  const ehImagem = EXTENSOES_VISUALIZADOR_IMAGEM.includes(extensaoDoArquivo(nome));
  const [urlVisualizador, setUrlVisualizador] = useState<string | null>(null);
  // Enquanto o Google não entrega a página, só o modal "Carregando..." aparece (o conteúdo fica montado, mas oculto).
  const [carregado, setCarregado] = useState(false);
  const [erro, setErro] = useState("");
  /** Muda a cada "Recarregar" (o visualizador do Google às vezes devolve a página em branco). */
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    if (ehImagem) return;
    let cancelado = false;
    // Busca o link uma vez ao abrir (obterUrlPublica muda a cada render da lista).
    obterUrlPublica()
      .then((url) => { if (!cancelado) setUrlVisualizador(urlDoVisualizadorGoogle(url)); })
      .catch((e) => {
        console.error("Erro ao preparar a pré-visualização", e);
        if (cancelado) return;
        setErro("Não foi possível exibir o arquivo. Use \"Baixar\" para abri-lo.");
        setCarregado(true);
      });
    return () => { cancelado = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // O Google às vezes não termina de carregar (página em branco, sem o evento load): depois de
  // 10 segundos o modal aparece mesmo assim, para o usuário poder usar o "Recarregar" ou o "Baixar".
  useEffect(() => {
    if (!urlVisualizador) return;
    const limite = window.setTimeout(() => setCarregado(true), 10_000);
    return () => window.clearTimeout(limite);
  }, [urlVisualizador, tentativa]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  // Renderizado em document.body: dentro da tela, o modal virava o último filho de um contêiner com
  // "space-y-*" e o item anterior (lista/rodapé) ganhava margem inferior, deslocando o rodapé.
  // O modo escuro (.dark num contêiner do app) é repassado ao portal.
  const [escuro] = useState(() => typeof document !== "undefined" && !!document.querySelector(".dark"));

  function recarregar() {
    setCarregado(false);
    setTentativa((t) => t + 1);
  }

  return createPortal(
    <div className={escuro ? "dark" : undefined}>
      {!carregado && <LoadingModal open message="Carregando..." />}
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4 py-6" style={carregado ? undefined : { visibility: "hidden" }}>
        <div className="absolute inset-0 bg-black/40" onClick={onClose} />
        <div className="relative w-full bg-white modal-dark p-0 shadow-xl shadow-black/20 flex flex-col" style={{ maxWidth: "90vw", maxHeight: "90vh", width: "auto" }}>
          <div className="flex items-center justify-between gap-4 bg-[#ccc] px-[15px]">
            <h2 className="text-base font-semibold truncate" style={{ color: "#000" }}>{titulo || nome}</h2>
            <button type="button" onClick={onClose} className="inline-flex h-9 items-center justify-center rounded-[3px] text-slate-700 transition cursor-pointer p-0" aria-label="Fechar">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6 6 18" /><path d="M6 6l12 12" /></svg>
            </button>
          </div>
          <div style={{ flex: "1 1 0%", minHeight: 0, overflow: "hidden", padding: "15px", display: "flex", alignItems: "center", justifyContent: "center" }}>
            {erro ? (
              <p className="px-6 py-10 text-sm text-slate-500">{erro}</p>
            ) : ehImagem ? (
              <VisualizadorImagem
                key={tentativa}
                url={urlArquivo}
                alt={titulo || nome}
                estilo={{ width: "min(85vw, 1000px)", height: "min(75vh, calc(90vh - 130px))" }}
                onPronto={() => setCarregado(true)}
              />
            ) : urlVisualizador ? (
              <iframe
                key={tentativa}
                src={urlVisualizador}
                title={nome}
                onLoad={() => setCarregado(true)}
                // Altura limitada ao espaço do modal (cabeçalho e botões ocupam ~130px dos 90vh).
                style={{ width: "min(85vw, 1000px)", height: "min(75vh, calc(90vh - 130px))", border: "none", display: "block", background: "#fff" }}
              />
            ) : null}
          </div>
          <div className="flex items-center justify-end gap-2 px-[15px] pb-[15px]">
            {!erro && (
              <button
                type="button"
                onClick={recarregar}
                // Mesmo estilo dos botões "Adicionar" e "Fechar" das telas.
                className="mr-auto inline-flex items-center rounded-[3px] border border-transparent bg-transparent px-4 py-2.5 text-sm font-normal text-[#066fc5] transition cursor-pointer focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#066fc5] focus-visible:outline-offset-2 active:outline active:outline-1 active:outline-[#066fc5] active:outline-offset-2"
              >
                Recarregar
              </button>
            )}
            <button type="button" onClick={onClose} className="px-4 py-2.5 text-sm text-black transition rounded-[3px] border-b button-cancel cursor-pointer min-w-[96px] justify-center" style={{ backgroundColor: "#bdbdbd", borderBottomColor: "#000" }}>
              Fechar
            </button>
            <button type="button" onClick={() => { window.location.href = urlBaixar; }} className="px-4 py-2.5 text-sm text-white transition rounded-[3px] border-b button-save cursor-pointer min-w-[96px] justify-center" style={{ backgroundColor: "#003056", borderBottomColor: "#000" }}>
              Baixar
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
