"use client";

import { useEffect, useRef, useState } from "react";

/** Extensões exibidas por este visualizador (o do Google não mostra imagens). */
export const EXTENSOES_VISUALIZADOR_IMAGEM = ["jpg", "jpeg", "png", "gif", "bmp", "webp", "svg"];

/** Níveis de zoom dos botões − / + (1 = imagem ajustada à área). */
const NIVEIS_ZOOM = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4, 6, 8];
const ZOOM_MIN = NIVEIS_ZOOM[0];
const ZOOM_MAX = NIVEIS_ZOOM[NIVEIS_ZOOM.length - 1];

interface VisualizadorImagemProps {
  /** Endereço do sistema que entrega a imagem (com a sessão do usuário). */
  url: string;
  alt: string;
  /** Tamanho da área (o mesmo do quadro do visualizador do Google). */
  estilo: React.CSSProperties;
  /** Imagem carregada (ou com erro): o modal deixa de mostrar o "Carregando...". */
  onPronto: () => void;
}

const limitar = (z: number) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z));

/**
 * Visualizador de imagens no mesmo visual do visualizador de documentos do Google: fundo escuro,
 * imagem centralizada e uma barra flutuante com zoom (− / percentual / +), ajustar à tela e girar.
 * A roda do mouse aproxima e afasta, o duplo clique alterna entre ajustada e 200%, e com zoom a
 * imagem é arrastada com o mouse.
 */
export default function VisualizadorImagem({ url, alt, estilo, onPronto }: VisualizadorImagemProps) {
  const [zoom, setZoom] = useState(1);
  const [rotacao, setRotacao] = useState(0);
  const [deslocamento, setDeslocamento] = useState({ x: 0, y: 0 });
  const [erro, setErro] = useState(false);
  const [arrastando, setArrastando] = useState(false);
  const arrasteRef = useRef<{ x: number; y: number; dx: number; dy: number } | null>(null);
  const areaRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  /** Girada de lado (90°/270°): fator para a imagem continuar cabendo na área. */
  const [fatorGiro, setFatorGiro] = useState(1);

  // Imagem de lado: cabe pela largura e altura trocadas (sem passar da área).
  useEffect(() => {
    const img = imgRef.current;
    const area = areaRef.current;
    if (!img || !area || Math.abs(rotacao / 90) % 2 === 0) { setFatorGiro(1); return; }
    const larguraUtil = area.clientWidth - 48; // padding de 24px de cada lado
    const alturaUtil = area.clientHeight - 48;
    setFatorGiro(Math.min(1, larguraUtil / img.offsetHeight, alturaUtil / img.offsetWidth));
  }, [rotacao]);

  function ajustar() {
    setZoom(1);
    setDeslocamento({ x: 0, y: 0 });
  }

  function mudarZoom(novo: number) {
    const z = limitar(novo);
    setZoom(z);
    // De volta ao tamanho ajustado (ou menor), a imagem volta ao centro.
    if (z <= 1) setDeslocamento({ x: 0, y: 0 });
  }

  const proximoNivel = (direcao: 1 | -1) =>
    direcao > 0
      ? NIVEIS_ZOOM.find((n) => n > zoom + 0.001) ?? ZOOM_MAX
      : [...NIVEIS_ZOOM].reverse().find((n) => n < zoom - 0.001) ?? ZOOM_MIN;

  // Roda do mouse: zoom (listener não passivo, para a página não rolar junto).
  useEffect(() => {
    const area = areaRef.current;
    if (!area) return;
    function onWheel(e: WheelEvent) {
      e.preventDefault();
      setZoom((z) => {
        const novo = limitar(z * (e.deltaY < 0 ? 1.15 : 1 / 1.15));
        if (novo <= 1) setDeslocamento({ x: 0, y: 0 });
        return novo;
      });
    }
    area.addEventListener("wheel", onWheel, { passive: false });
    return () => area.removeEventListener("wheel", onWheel);
  }, []);

  // Arrastar com zoom.
  useEffect(() => {
    if (!arrastando) return;
    function onMove(e: MouseEvent) {
      const a = arrasteRef.current;
      if (!a) return;
      setDeslocamento({ x: a.dx + (e.clientX - a.x), y: a.dy + (e.clientY - a.y) });
    }
    function onUp() {
      setArrastando(false);
      arrasteRef.current = null;
    }
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, [arrastando]);

  const podeArrastar = zoom > 1;
  const botao = "inline-flex h-8 w-8 items-center justify-center rounded-full text-white/90 hover:bg-white/15 cursor-pointer disabled:opacity-40 disabled:cursor-default";
  const icone = { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };

  return (
    <div
      ref={areaRef}
      className="visualizador-imagem relative overflow-hidden select-none"
      style={{ ...estilo, background: "#3c3c3c", cursor: podeArrastar ? (arrastando ? "grabbing" : "grab") : "default" }}
      onMouseDown={(e) => {
        if (!podeArrastar || e.button !== 0) return;
        e.preventDefault();
        arrasteRef.current = { x: e.clientX, y: e.clientY, dx: deslocamento.x, dy: deslocamento.y };
        setArrastando(true);
      }}
      onDoubleClick={() => (zoom > 1 ? ajustar() : mudarZoom(2))}
    >
      {erro ? (
        <div className="absolute inset-0 flex items-center justify-center px-6 text-center text-white/90 text-2xl">
          Não foi possível visualizar o arquivo
        </div>
      ) : (
        <div className="absolute inset-0 flex items-center justify-center p-6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            ref={(el) => { imgRef.current = el; if (el?.complete && el.naturalWidth > 0) onPronto(); }}
            src={url}
            alt={alt}
            draggable={false}
            onLoad={onPronto}
            onError={() => { setErro(true); onPronto(); }}
            className="max-h-full max-w-full object-contain shadow-[0_2px_12px_rgba(0,0,0,0.5)]"
            style={{
              transform: `translate(${deslocamento.x}px, ${deslocamento.y}px) scale(${zoom * fatorGiro}) rotate(${rotacao}deg)`,
              transition: arrastando ? "none" : "transform 120ms ease-out",
              background: "repeating-conic-gradient(#d9d9d9 0% 25%, #fff 0% 50%) 50% / 16px 16px",
            }}
          />
        </div>
      )}

      {/* Barra flutuante (no estilo da barra de páginas/zoom do visualizador do Google) */}
      {!erro && (
        <div
          className="absolute left-1/2 top-3 z-10 flex -translate-x-1/2 items-center gap-1 rounded-full px-2 py-1 text-sm text-white shadow-lg"
          style={{ background: "rgba(32, 33, 36, 0.88)" }}
          onMouseDown={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
        >
          <button type="button" className={botao} onClick={() => mudarZoom(proximoNivel(-1))} disabled={zoom <= ZOOM_MIN} aria-label="Diminuir zoom">
            <svg {...icone}><path d="M5 12h14" /></svg>
          </button>
          <span className="min-w-[52px] text-center tabular-nums">{Math.round(zoom * 100)}%</span>
          <button type="button" className={botao} onClick={() => mudarZoom(proximoNivel(1))} disabled={zoom >= ZOOM_MAX} aria-label="Aumentar zoom">
            <svg {...icone}><path d="M12 5v14" /><path d="M5 12h14" /></svg>
          </button>
          <span className="mx-1 h-5 w-px bg-white/30" />
          <button type="button" className={botao} onClick={ajustar} aria-label="Ajustar à tela">
            <svg {...icone}><path d="M8 3H5a2 2 0 0 0-2 2v3" /><path d="M21 8V5a2 2 0 0 0-2-2h-3" /><path d="M3 16v3a2 2 0 0 0 2 2h3" /><path d="M16 21h3a2 2 0 0 0 2-2v-3" /></svg>
          </button>
          <button type="button" className={botao} onClick={() => setRotacao((r) => r - 90)} aria-label="Girar para a esquerda">
            <svg {...icone}><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" /><path d="M3 3v5h5" /></svg>
          </button>
          <button type="button" className={botao} onClick={() => setRotacao((r) => r + 90)} aria-label="Girar para a direita">
            <svg {...icone}><path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" /><path d="M21 3v5h-5" /></svg>
          </button>
        </div>
      )}
    </div>
  );
}
