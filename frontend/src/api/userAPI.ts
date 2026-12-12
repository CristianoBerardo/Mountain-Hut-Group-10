import { requestJSON } from "./request";

export interface HikerSearchResultDTO {
  id: string;
  firebase_uid: string;
  name: string;
  surname: string;
  email: string;
  mobile_number: string;
  notes?: string;
  emergency_contact?: string;
  role: string;
}

export type CreateHikerByEmployeeDTO =
  | {
      mode: "temporary";
      name: string;
      mobile_number?: string;
    }
  | {
      mode: "full";
      name: string;
      surname: string;
      email: string;
      mobile_number: string;
      notes?: string;
      emergency_contact?: string;
    };

export interface CreateHikerByEmployeeResponseDTO {
  hiker: HikerSearchResultDTO;
  generatedPassword?: string;
}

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
