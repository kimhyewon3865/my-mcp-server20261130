import { createMcpHandler } from 'mcp-handler'
import { registerServer } from '../../../src/register-server'

const handler = async (req: Request) => {
    const accountId = req.headers.get('CLOUDFLARE_ACCOUNT_ID')?.trim()
    const apiToken = req.headers.get('CLOUDFLARE_API_TOKEN')?.trim()
    const cloudflare =
        accountId && apiToken ? { accountId, apiToken } : undefined

    return createMcpHandler(
        (server) => {
            registerServer(server, cloudflare)
        },
        {
            serverInfo: {
                name: 'typescript-mcp-server',
                version: '1.0.0'
            }
        }
    )(req)
}

export const maxDuration = 60

export { handler as GET, handler as POST }
