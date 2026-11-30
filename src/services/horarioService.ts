import { createCadastroGeralService } from "@/services/cadastroGeralService";
import type { Horario } from "@/types/horario";

const service = createCadastroGeralService<Horario>("horario", "horario_sequence");

export const obterHorarios = service.obterTodos;
export const criarHorario = service.criar;
export const atualizarHorario = service.atualizar;
export const excluirHorario = service.excluir;
