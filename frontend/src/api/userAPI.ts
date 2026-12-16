import type {
  CreateHikerByEmployeeDTO,
  CreateHikerByEmployeeResponseDTO,
  HikerSearchResultDTO,
} from "../dto/UserDTO";
export type { HikerSearchResultDTO } from "../dto/UserDTO";
import { requestJSON } from "./request";

export function searchHikers(query: string): Promise<HikerSearchResultDTO[]> {
  const params = new URLSearchParams({ q: query });
  return requestJSON<HikerSearchResultDTO[]>(
    `/users/search?${params.toString()}`,
  );
}

export function createHikerByEmployee(
  body: CreateHikerByEmployeeDTO,
): Promise<CreateHikerByEmployeeResponseDTO> {
  return requestJSON<CreateHikerByEmployeeResponseDTO>(
    "/users/hiker",
    "POST",
    body,
  );
}
