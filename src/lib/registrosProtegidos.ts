/**
 * Registros que já vêm com o sistema (scripts/seed.mjs) e que ninguém altera nem exclui:
 *   - usuário 'quasar': acesso total quando não tem perfis; com o perfil 'Quasar', idem;
 *   - perfil 'Quasar': todas as funções e permissões, sempre (inclusive as criadas no
 *     futuro: o config_funcoes/config_permissoes dele é ignorado). Só o usuário 'quasar' o usa;
 *   - imagem 'Logo Quasar - Colorida' (identificada pelo caminho no Storage).
 * Usado pela tela e pelo servidor (src/lib/server/acesso.ts e rotas de arquivos).
 */

export const USUARIO_QUASAR = "quasar";
export const PERFIL_QUASAR = "Quasar";
export const CAMINHO_LOGO_QUASAR = "images/logo-quasar-colorida.png";

const normalizar = (valor: unknown) => String(valor ?? "").trim().toLowerCase();

/** Usuário 'quasar' (pelo nome de usuário). */
export function ehUsuarioQuasar(usuario?: { ds_usuario?: unknown } | null): boolean {
  return normalizar(usuario?.ds_usuario) === USUARIO_QUASAR;
}

/** Perfil 'Quasar' (pelo nome do perfil). */
export function ehPerfilQuasar(perfil?: { ds_perfil?: unknown } | null): boolean {
  return normalizar(perfil?.ds_perfil) === PERFIL_QUASAR.toLowerCase();
}

/** Prefixo da rota que entrega o arquivo à tela (o mesmo de src/lib/server/storage.ts). */
const PREFIXO_ROTA = "/api/imagens/arquivo/";

/** Caminho no Storage a partir do que a imagem guarda: "images/x.png" (banco) ou "/api/imagens/arquivo/images/x.png" (tela). */
function caminhoDaImagem(valor: unknown): string {
  let texto = String(valor ?? "").trim();
  if (texto.startsWith(PREFIXO_ROTA)) texto = texto.slice(PREFIXO_ROTA.length);
  try {
    texto = decodeURIComponent(texto);
  } catch {
    /* mantém como veio */
  }
  return texto.replace(/^\/+/, "");
}

/** Imagem protegida (a logo do sistema): pelo caminho no Storage ou pelo arquivo. */
export function ehImagemProtegida(imagem?: { ds_caminho_storage?: unknown; ie_arquivo?: unknown } | null): boolean {
  if (!imagem) return false;
  return caminhoDaImagem(imagem.ds_caminho_storage) === CAMINHO_LOGO_QUASAR || caminhoDaImagem(imagem.ie_arquivo) === CAMINHO_LOGO_QUASAR;
}

/** Caminho (do Storage ou da rota) que aponta para a imagem protegida. */
export function ehCaminhoProtegido(caminho: unknown): boolean {
  return caminhoDaImagem(caminho) === CAMINHO_LOGO_QUASAR;
}
