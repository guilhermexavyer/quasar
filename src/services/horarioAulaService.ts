import { createCadastroGeralService } from "@/services/cadastroGeralService";
import type { HorarioAula } from "@/types/horarioAula";

const service = createCadastroGeralService<HorarioAula>("horario_aula", "horario_aula_sequence");

export const obterHorariosAula = service.obterTodos;
export const criarHorarioAula = service.criar;
export const atualizarHorarioAula = service.atualizar;
export const excluirHorarioAula = service.excluir;
