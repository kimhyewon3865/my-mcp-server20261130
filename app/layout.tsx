import type { ReactNode } from 'react'

export const metadata = {
    title: 'TypeScript MCP Server',
    description: 'Vercel에 배포할 수 있는 HTTP MCP 서버'
}

export default function RootLayout({ children }: { children: ReactNode }) {
    return (
        <html lang="ko">
            <body>{children}</body>
        </html>
    )
}
