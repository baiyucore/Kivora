export interface AiIdentity { id: string; metadata?: Record<string, unknown> }

export interface AiAuthRequest { headers: Record<string, string | string[] | undefined>; cookies?: Record<string, string>; aiIdentity?: AiIdentity }
export interface AiAuthVerifier { verify(request: AiAuthRequest): Promise<AiIdentity | null> }
