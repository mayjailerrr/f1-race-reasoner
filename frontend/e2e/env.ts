const frontendPort = process.env.FRONTEND_PORT ?? '3000'

export const baseURL = process.env.E2E_BASE_URL ?? `http://localhost:${frontendPort}`
