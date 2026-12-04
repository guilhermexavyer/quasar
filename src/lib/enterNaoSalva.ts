/**
 * Enter não salva formulários de registro: o atalho para salvar é só o Ctrl+S (Ctrl+Shift+S).
 *
 * O navegador envia o formulário ao teclar Enter num campo de texto ("envio implícito"). Nos
 * formulários de registro (os que têm o botão "Salvar") esse envio é bloqueado; os demais
 * (login, filtros, lookups) continuam respondendo ao Enter. Os tratadores de Enter dos próprios
 * campos (onKeyDown) continuam funcionando: só o envio padrão é cancelado.
 */

/** Campos em que o Enter envia o formulário (textarea quebra linha; botões e checkboxes não enviam). */
const TIPOS_QUE_ENVIAM = new Set([
  "text", "search", "email", "url", "tel", "password", "number",
  "date", "datetime-local", "month", "time", "week", "",
]);

/** Formulário de registro: tem um botão de envio "Salvar". */
function formularioDeRegistro(form: HTMLFormElement): boolean {
  if (form.dataset.enterSalva === "true") return false;
  if (form.dataset.enterSalva === "false") return true;
  return Array.from(form.querySelectorAll("button")).some((b) => {
    const tipo = (b.getAttribute("type") ?? "submit").toLowerCase();
    return tipo === "submit" && (b.textContent ?? "").trim() === "Salvar";
  });
}

function aoTeclar(e: KeyboardEvent) {
  if (e.key !== "Enter" || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
  const alvo = e.target;
  if (!(alvo instanceof HTMLInputElement)) return;
  if (!TIPOS_QUE_ENVIAM.has((alvo.getAttribute("type") ?? "").toLowerCase())) return;
  const form = alvo.form;
  if (form && formularioDeRegistro(form)) e.preventDefault();
}

/** Instala o bloqueio (uma vez, no documento). Retorna a remoção. */
export function instalarBloqueioEnter(): () => void {
  document.addEventListener("keydown", aoTeclar, true);
  return () => document.removeEventListener("keydown", aoTeclar, true);
}
