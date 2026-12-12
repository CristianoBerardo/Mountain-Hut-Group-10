import type {
    UserLoginResponseDTO,
    UserRegisterDTO
} from "../dto/UserDTO";

const API_BASE_URL = `${import.meta.env.VITE_API_BASE_URL || ""}/api/v1/auth`;

export class AuthApiError extends Error {
    readonly status: number;
    readonly code?: string;

    constructor(message: string, status: number, code?: string) {
        super(message);
        this.name = "AuthApiError";
        this.status = status;
        this.code = code;
    }
}

async function parseErrorResponse(response: Response, fallbackPrefix: string): Promise<AuthApiError> {
    const data = await response.json().catch(() => null) as { error?: unknown; code?: unknown } | null;
    const code = typeof data?.code === "string" ? data.code : undefined;
    const errorMessage = typeof data?.error === "string" ? data.error : undefined;
    const message = errorMessage
        ? `${errorMessage} (${response.status})`
        : `${fallbackPrefix} (${response.status})`;
    return new AuthApiError(message, response.status, code);
}

export async function loginUser(
    token: string,
): Promise<UserLoginResponseDTO> {

    const response = await fetch(`${API_BASE_URL}/login`, {
        method: "POST",
        headers: {
            Authorization: `Bearer ${token}`
        },
    });

     if (!response.ok) {
        throw await parseErrorResponse(response, "Failed to login user");
    }

    return response.json();
}

export async function registerUser(
    token: string,
    body: UserRegisterDTO,
): Promise<UserLoginResponseDTO> {

    const response = await fetch(`${API_BASE_URL}/register`, {
        method: "POST",
        headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json"
        },
        body: JSON.stringify(body)
    });

     if (!response.ok) {
        throw await parseErrorResponse(response, "Failed to register user");
    }

    return response.json();
}

export async function requestPasswordReset(
    email: string,
): Promise<{ message: string }> {
    const response = await fetch(`${API_BASE_URL}/forgot-password`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
        },
        body: JSON.stringify({ email }),
    });

    if (!response.ok) {
        throw await parseErrorResponse(
            response,
            "Could not send password reset email",
        );
    }

    return response.json();
}

export async function confirmPasswordReset(
    token: string,
    newPassword: string,
): Promise<{ message: string }> {
    const response = await fetch(`${API_BASE_URL}/reset-password`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
        },
        body: JSON.stringify({ token, newPassword }),
    });

    if (!response.ok) {
        throw await parseErrorResponse(response, "Could not reset password");
    }

    return response.json();
}