export interface UserLoginDTO {
  username: string;
  password: string;
}

export interface UserDTONoPassword {
  id: string;
  name: string;
  surname: string;
  email: string;
  mobileNumber: string;
  notes: string | null;
  emergencyContact: string | null;
  role: string;
}

export interface UserLoginResponseDTO {
  message: string;
  token: string;
  user: UserDTONoPassword;
}

export interface UserRegisterDTO {
  name: string;
  surname: string;
  email: string;
  mobile_number: string;
  notes?: string;
  emergency_contact?: string;
}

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
