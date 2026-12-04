import { createCadastroGeralService } from "@/services/cadastroGeralService";
import type { Serie } from "@/types/serie";

const service = createCadastroGeralService<Serie>("serie", "serie_sequence");

export const obterSeries = service.obterTodos;
export const criarSerie = service.criar;
export const atualizarSerie = service.atualizar;
export const excluirSerie = service.excluir;
